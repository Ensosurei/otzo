import 'server-only';

import { randomUUID } from 'node:crypto';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getMongoDb } from '@/lib/mongodb';
import { getTicketSql, lockActiveUser, withTicketTransaction as transaction } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';
import { maxTicketsPerEvent, type OrderStatus, type PurchasedEvent, type TicketOrder } from '@/lib/purchase-data';

interface OrderRow extends RowDataPacket {
  id: string;
  code: string;
  status: OrderStatus;
  selectionExpires: string;
  expires: string;
  expired: number;
  total: string;
  paid: string | null;
}

export async function getSelectionWindow(user: number, eventId: string) {
  const [rows] = await getTicketSql().execute<RowDataPacket[]>(
    "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', expires_at) / 1000 AS deadline FROM ticket_selection_windows WHERE user_id = ? AND event_id = ?",
    [user, eventId],
  );
  return rows[0] ? Number(rows[0].deadline) : null;
}

async function remainingTickets(db: PoolConnection, user: number | string, eventId: string) {
  // Read current rows after locking the account so concurrent reservations share the same quota.
  const [items] = await db.execute<RowDataPacket[]>(
    `SELECT i.order_item_id FROM ticket_orders o JOIN ticket_order_items i ON i.order_id = o.order_id
     WHERE o.user_id = ? AND i.event_id = ? AND (o.status = 'PAID'
       OR (o.status IN ('RESERVED', 'PAYMENT_RETRY') AND COALESCE(o.payment_grace_until, o.hold_expires_at) > UTC_TIMESTAMP(3)))
     LIMIT ${maxTicketsPerEvent} FOR UPDATE`,
    [String(user), eventId],
  );
  return maxTicketsPerEvent - items.length;
}

export async function startSelectionWindow(user: number, eventId: string) {
  return await transaction(async db => {
    if (!await lockActiveUser(db, user)) return null;
    const [rows] = await db.execute<RowDataPacket[]>('SELECT 1 FROM ticket_seats WHERE event_id = ? LIMIT 1', [eventId]);
    if (!rows.length) return null;
    await db.execute(
      `INSERT INTO ticket_selection_windows (user_id, event_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP(3) + INTERVAL 5 MINUTE)
       ON DUPLICATE KEY UPDATE expires_at = IF(expires_at > UTC_TIMESTAMP(3), expires_at, VALUES(expires_at))`,
      [user, eventId],
    );
    const [windows] = await db.execute<RowDataPacket[]>(
      'SELECT UNIX_TIMESTAMP(expires_at) AS deadline FROM ticket_selection_windows WHERE user_id = ? AND event_id = ?', [user, eventId],
    );
    return { expiresAt: Number(windows[0].deadline) * 1000, remaining: await remainingTickets(db, user, eventId) };
  });
}

const orderColumns = `CAST(order_id AS CHAR) AS id, order_code AS code, status, total_amount AS total,
  UNIX_TIMESTAMP(hold_expires_at) AS selectionExpires,
  UNIX_TIMESTAMP(COALESCE(payment_grace_until, hold_expires_at)) AS expires,
  COALESCE(payment_grace_until, hold_expires_at) <= UTC_TIMESTAMP(3) AS expired,
  UNIX_TIMESTAMP(paid_at) AS paid`;

export async function reserveSeats(user: string, eventId: string, ids: string[], requestId: string) {
  const key = `demo:${user}:${requestId}`;
  try {
    return await transaction(async db => {
      if (!await lockActiveUser(db, user)) return { code: null, rejected: ids, unavailableAccount: true };
      const [prior] = await db.execute<OrderRow[]>(`SELECT ${orderColumns} FROM ticket_orders WHERE idempotency_key = ? FOR UPDATE`, [key]);
      if (prior[0]) {
        return { code: prior[0].code, rejected: [] };
      }
      const remaining = await remainingTickets(db, user, eventId);
      if (ids.length > remaining) return { code: null, rejected: [], remaining };
      const [rows] = await db.query<RowDataPacket[]>(
        `SELECT CAST(seat_id AS CHAR) AS id, price_amount AS price, ${seatAvailable} AS available
         FROM ticket_seats WHERE event_id = ? AND seat_id IN (?) ORDER BY seat_id FOR UPDATE`,
        [eventId, ids],
      );
      const selected = rows.filter(seat => Number(seat.available) === 1);
      const rejected = ids.filter(id => !selected.some(seat => seat.id === id));
      if (!selected.length) return { code: null, rejected };
      const code = `OT-${randomUUID()}`;
      const total = selected.reduce((sum, seat) => sum + Math.round(Number(seat.price) * 100), 0) / 100;
      const [created] = await db.execute<ResultSetHeader>(
        `INSERT INTO ticket_orders (order_code, user_id, status, subtotal, total_amount, idempotency_key, hold_expires_at, payment_grace_until)
         SELECT ?, ?, 'RESERVED', ?, ?, ?, expires_at, expires_at + INTERVAL 2 MINUTE
         FROM ticket_selection_windows WHERE user_id = ? AND event_id = ? AND expires_at > UTC_TIMESTAMP(3)`,
        [code, user, total, total, key, user, eventId],
      );
      if (!created.affectedRows) return { code: null, rejected: [], expired: true };
      const [stored] = await db.execute<OrderRow[]>(`SELECT ${orderColumns} FROM ticket_orders WHERE order_code = ?`, [code]);
      const orderId = stored[0].id;
      await db.query('INSERT INTO ticket_order_items (order_id, seat_id, event_id, unit_price) VALUES ?',
        [selected.map(seat => [orderId, seat.id, eventId, seat.price])]);
      await db.query(
        `UPDATE ticket_seats s JOIN ticket_orders o ON o.order_id = ?
         SET s.status = 'HELD', s.held_by_user_id = o.user_id, s.hold_order_id = o.order_id, s.held_at = UTC_TIMESTAMP(3),
         s.hold_expires_at = o.hold_expires_at, s.payment_grace_until = o.payment_grace_until
         WHERE s.seat_id IN (?)`,
        [orderId, selected.map(seat => seat.id)],
      );
      return { code, rejected };
    });
  } catch (error) {
    if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error;
    const [prior] = await getTicketSql().execute<OrderRow[]>(`SELECT ${orderColumns} FROM ticket_orders WHERE idempotency_key = ?`, [key]);
    if (!prior[0]) throw error;
    return { code: prior[0].code, rejected: [] };
  }
}

async function releaseOrders(db: PoolConnection, ids: string[]) {
  if (!ids.length) return;
  await db.query("UPDATE ticket_orders SET status = 'CANCELLED' WHERE order_id IN (?)", [ids]);
  await db.query(
    `UPDATE ticket_seats SET status = 'AVAILABLE', held_by_user_id = NULL, hold_order_id = NULL,
     held_at = NULL, hold_expires_at = NULL, payment_grace_until = NULL
     WHERE hold_order_id IN (?) AND status = 'HELD'`, [ids],
  );
}

export async function cancelCheckout(user: string, target: { code: string } | { eventId: string }) {
  return transaction(async db => {
    if (!await lockActiveUser(db, user)) return 'signed-out';
    if ('code' in target) {
      const [rows] = await db.execute<OrderRow[]>(
        `SELECT ${orderColumns} FROM ticket_orders WHERE order_code = ? AND user_id = ? AND idempotency_key LIKE 'demo:%' FOR UPDATE`,
        [target.code, user],
      );
      const order = rows[0];
      if (!order) return 'missing';
      if (order.status === 'PAID') return 'paid';
      if (order.status === 'CANCELLED') return 'cancelled';
      if (order.status === 'EXPIRED' || Number(order.expired) === 1) return 'expired';
      await releaseOrders(db, [order.id]);
      await db.execute(
        `DELETE FROM ticket_selection_windows WHERE user_id = ?
         AND event_id IN (SELECT event_id FROM ticket_order_items WHERE order_id = ?)
         AND expires_at = (SELECT hold_expires_at FROM ticket_orders WHERE order_id = ?)`, [user, order.id, order.id],
      );
    } else {
      const [orders] = await db.execute<RowDataPacket[]>(
        `SELECT CAST(o.order_id AS CHAR) AS id FROM ticket_orders o
         JOIN ticket_selection_windows w ON w.user_id = ? AND w.event_id = ? AND w.expires_at = o.hold_expires_at
         WHERE o.user_id = ? AND o.status IN ('RESERVED', 'PAYMENT_RETRY') AND o.idempotency_key LIKE 'demo:%'
         AND EXISTS (SELECT 1 FROM ticket_order_items i WHERE i.order_id = o.order_id AND i.event_id = w.event_id)
         ORDER BY o.order_id FOR UPDATE`, [user, target.eventId, user],
      );
      await releaseOrders(db, orders.map(order => order.id));
      await db.execute('DELETE FROM ticket_selection_windows WHERE user_id = ? AND event_id = ?', [user, target.eventId]);
    }
    return 'cancelled';
  });
}

export async function completeOrder(user: string, code: string, action: 'approve' | 'decline') {
  return await transaction(async db => {
    if (!await lockActiveUser(db, user)) return;
    const [rows] = await db.execute<OrderRow[]>(
      `SELECT ${orderColumns} FROM ticket_orders WHERE order_code = ? AND user_id = ? AND idempotency_key LIKE 'demo:%' FOR UPDATE`, [code, user],
    );
    const order = rows[0];
    if (!order || !['RESERVED', 'PAYMENT_RETRY'].includes(order.status) || Number(order.expired) === 1) return;
    const [items] = await db.execute<RowDataPacket[]>(
      'SELECT CAST(i.order_item_id AS CHAR) AS id, CAST(i.seat_id AS CHAR) AS seat FROM ticket_order_items i WHERE i.order_id = ? ORDER BY i.seat_id',
      [order.id],
    );
    const seats = items.map(item => item.seat);
    const [locked] = await db.query<RowDataPacket[]>(
      "SELECT seat_id FROM ticket_seats WHERE seat_id IN (?) AND status = 'HELD' AND hold_order_id = ? ORDER BY seat_id FOR UPDATE",
      [seats, order.id],
    );
    if (locked.length !== items.length || !items.length) return;
    if (action === 'decline') {
      if (order.status === 'PAYMENT_RETRY') return;
      const [updated] = await db.execute<ResultSetHeader>(
        `UPDATE ticket_orders SET status = 'PAYMENT_RETRY'
         WHERE order_id = ? AND COALESCE(payment_grace_until, hold_expires_at) > UTC_TIMESTAMP(3)`, [order.id],
      );
      if (!updated.affectedRows) return;
    } else {
      const [updated] = await db.execute<ResultSetHeader>(
        `UPDATE ticket_orders SET status = 'PAID', paid_at = UTC_TIMESTAMP(3)
         WHERE order_id = ? AND COALESCE(payment_grace_until, hold_expires_at) > UTC_TIMESTAMP(3)`, [order.id],
      );
      if (!updated.affectedRows) return;
      await db.query(
        `UPDATE ticket_seats SET status = 'SOLD', sold_at = UTC_TIMESTAMP(3), held_by_user_id = NULL,
         hold_order_id = NULL, held_at = NULL, hold_expires_at = NULL, payment_grace_until = NULL WHERE seat_id IN (?)`, [seats],
      );
      for (const item of items) {
        await db.execute('UPDATE ticket_order_items SET ticket_id = ? WHERE order_item_id = ?', [`${code}-${item.id}`, item.id]);
      }
    }
    await db.execute(
      'INSERT INTO ticket_payment_attempts (order_id, provider, provider_payment_id, status, amount) VALUES (?, ?, ?, ?, ?)',
      [order.id, 'otzo-demo', `${code}-${action}`, action === 'approve' ? 'APPROVED' : 'DECLINED', order.total],
    );
  });
}

export async function readOrder(user: string, code: string): Promise<TicketOrder | null> {
  const sql = getTicketSql();
  const [orders] = await sql.execute<OrderRow[]>(
    `SELECT ${orderColumns} FROM ticket_orders WHERE order_code = ? AND user_id = ? AND idempotency_key LIKE 'demo:%'`, [code, user],
  );
  const order = orders[0];
  if (!order) return null;
  const [items] = await sql.execute<RowDataPacket[]>(
    `SELECT CAST(i.order_item_id AS CHAR) AS itemId, CAST(i.seat_id AS CHAR) AS id, i.event_id AS eventId,
     i.unit_price AS amount, i.ticket_id AS ticketId, s.zone_name AS zone, CONCAT(s.row_label,s.seat_number) AS label
     FROM ticket_order_items i JOIN ticket_seats s ON s.seat_id = i.seat_id
     WHERE i.order_id = ? ORDER BY s.seat_id`, [order.id],
  );
  if (!items.length) return null;

  let ticketsReady = false;
  if (order.status === 'PAID' && items.every(item => item.ticketId)) {
    try {
      const mongo = await getMongoDb();
      await mongo.collection<{ _id: string }>('tickets').bulkWrite(items.map(item => ({
        updateOne: {
          filter: { _id: item.ticketId }, upsert: true,
          update: { $setOnInsert: {
            eventId: item.eventId, orderId: order.id, orderItemId: item.itemId, userId: user, seatIds: [item.id],
            ticketCode: item.ticketId, status: 'issued', isDemo: true, issuedAt: new Date(Number(order.paid) * 1000),
          } },
        },
      })));
      ticketsReady = true;
    } catch {
      // The receipt remains in SQL and the ticket can be issued on a later attempt.
    }
  }

  const expired = Number(order.expired) === 1 && ['RESERVED', 'PAYMENT_RETRY'].includes(order.status);
  return {
    code, eventId: items[0].eventId, status: expired ? 'EXPIRED' : order.status,
    selectionExpiresAt: Number(order.selectionExpires) * 1000, expiresAt: Number(order.expires) * 1000,
    total: Number(order.total), ticketsReady, purchasedAt: order.paid ? Number(order.paid) * 1000 : null,
    seats: items.map(item => ({ id: item.id, label: item.label, zone: item.zone, amount: Number(item.amount) })),
  };
}

export async function listOrders(user: string) {
  const [rows] = await getTicketSql().execute<OrderRow[]>(
    "SELECT order_code AS code FROM ticket_orders WHERE user_id = ? AND status = 'PAID' AND idempotency_key LIKE 'demo:%' ORDER BY paid_at DESC LIMIT 20", [user],
  );
  const orders = (await Promise.all(rows.map(row => readOrder(user, row.code)))).filter(order => order !== null);
  if (!orders.length) return orders;
  try {
    const db = await getMongoDb();
    const events = await db.collection<{
      _id: string; title: string; artists?: { name: string }[]; startsAt?: Date; venueId?: string; images?: { url: string }[];
    }>('events').find({ _id: { $in: [...new Set(orders.map(order => order.eventId))] } }).toArray();
    const venues = await db.collection<{ _id: string; name: string; address?: { city?: string } }>('venues')
      .find({ _id: { $in: events.flatMap(event => event.venueId ? [event.venueId] : []) } }).toArray();
    const byVenue = new Map(venues.map(venue => [venue._id, venue]));
    const byEvent = new Map<string, PurchasedEvent>();
    for (const event of events) {
      const venue = event.venueId ? byVenue.get(event.venueId) : undefined;
      const stamp = event.startsAt ? new Date(event.startsAt).getTime() : NaN;
      byEvent.set(event._id, {
        title: event.title, artist: event.artists?.map(item => item.name).join(', ') ?? '', image: event.images?.[0]?.url ?? '',
        venue: venue?.name ?? '', city: venue?.address?.city ?? '', startsAt: Number.isFinite(stamp) ? stamp : null,
      });
    }
    return orders.map(order => ({ ...order, event: byEvent.get(order.eventId) }));
  } catch {
    return orders;
  }
}
