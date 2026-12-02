import { randomUUID } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getMongoClient, getMongoDb } from '@/lib/mongodb';
import { getTicketSql } from '@/lib/ticket-sql';
import type { AdminEvent } from '@/lib/admin-event';
import { CoverError, resolveCover } from '@/lib/resolve-cover';
import { seatAvailable } from '@/lib/seat-availability';

interface EventDoc {
  _id: string;
  title?: string;
  artists?: { name: string }[];
  category?: AdminEvent['category'];
  description?: string;
  startsAt?: Date;
  venueId?: string;
  images?: { url: string }[];
  status?: string;
  updatedAt?: Date;
}

interface VenueDoc {
  _id: string;
  name?: string;
  address?: { city?: string };
}

const noStore = { 'Cache-Control': 'no-store' };
const validId = /^[a-zA-Z0-9_-]{1,80}$/;

function failed() {
  return Response.json({ error: 'No pudimos completar la operación. Inténtalo de nuevo.' }, { status: 503 });
}

export async function GET(request: Request) {
  try {
    const account = await getSessionAccount();
    if (!account || !['Administrador', 'Auditor'].includes(account.rol)) {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    }

    const db = await getMongoDb();
    const summary = new URL(request.url).searchParams.get('resumen') === '1';
    const [events, venues, inventory] = await Promise.all([
      db.collection<EventDoc>('events').find({ status: { $ne: 'cancelled' } }).sort({ startsAt: 1 }).toArray(),
      db.collection<VenueDoc>('venues').find({}).toArray(),
      summary ? Promise.resolve(null) : getTicketSql().query<RowDataPacket[]>(
        `SELECT event_id, zone_name, COALESCE(MIN(CASE WHEN ${seatAvailable} THEN price_amount END), MIN(price_amount)) AS price, SUM(${seatAvailable}) AS available,
          COUNT(*) AS capacity FROM ticket_seats GROUP BY event_id, zone_name`,
      ).then(([rows]) => rows).catch(() => null),
    ]);
    const venueById = new Map(venues.map(venue => [venue._id, venue]));
    const inventoryByEvent = new Map<string, NonNullable<AdminEvent['prices']>>();
    for (const row of inventory ?? []) {
      const list = inventoryByEvent.get(row.event_id) ?? [];
      list.push({ zone: row.zone_name, amount: Number(row.price), available: Number(row.available), capacity: Number(row.capacity) });
      inventoryByEvent.set(row.event_id, list);
    }
    const result: AdminEvent[] = events.map(event => {
      const venue = event.venueId ? venueById.get(event.venueId) : undefined;
      const startsAt = event.startsAt ? new Date(event.startsAt) : null;
      return {
        id: event._id, title: event.title ?? '', artist: event.artists?.map(artist => artist.name).join(', ') ?? '',
        category: event.category ?? 'Música', description: event.description ?? '',
        startsAt: startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt.toISOString() : '',
        venue: venue?.name ?? '', city: venue?.address?.city ?? '', image: event.images?.[0]?.url ?? '',
        prices: inventory ? inventoryByEvent.get(event._id) ?? [] : null,
      };
    });
    return Response.json(result, { headers: noStore });
  } catch {
    return failed();
  }
}

function field(payload: Record<string, unknown>, key: string, length: number) {
  const value = payload[key];
  return typeof value === 'string' && value.length <= length ? value.trim() : '';
}

export async function POST(request: Request) {
  try {
    const account = await getSessionAccount();
    if (account?.rol !== 'Administrador') {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    }
    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload !== 'object') return Response.json({ error: 'Revisa los datos.' }, { status: 400 });

    const action = payload.action;
    const id = field(payload, 'id', 80);
    const invalid = () => Response.json({ error: 'Revisa los datos del formulario.' }, { status: 400 });
    if (action === 'cover') {
      const url = await resolveCover(field(payload, 'image', 900));
      return Response.json({ url }, { headers: noStore });
    }
    if (action === 'price') {
      const zone = field(payload, 'zone', 100);
      const amount = payload.amount;
      if (!validId.test(id) || !zone || typeof amount !== 'number' || !Number.isFinite(amount)
        || amount < 0 || amount > 99999999.99) return invalid();
      const [result] = await getTicketSql().execute<ResultSetHeader>(
        `UPDATE ticket_seats SET price_amount = ? WHERE event_id = ? AND zone_name = ? AND ${seatAvailable}`,
        [amount, id, zone],
      );
      return result.affectedRows ? Response.json({ id }) : Response.json({ error: 'No hay asientos disponibles en esta zona.' }, { status: 409 });
    }
    if (action === 'capacity') {
      const zone = field(payload, 'zone', 100);
      const target = payload.capacity;
      if (!validId.test(id) || !zone || typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > 10000) return invalid();
      const sql = getTicketSql();
      const connection = await sql.getConnection();
      try {
        await connection.beginTransaction();
        const [rows] = await connection.execute<RowDataPacket[]>(
          `SELECT seat_id, row_label, seat_number, status, hold_expires_at, payment_grace_until,
           (status = 'SOLD' OR (status = 'HELD' AND COALESCE(payment_grace_until, hold_expires_at) > UTC_TIMESTAMP(3))) AS protected
           FROM ticket_seats WHERE event_id = ? AND zone_name = ? ORDER BY seat_id FOR UPDATE`, [id, zone],
        );
        if (!rows.length) { await connection.rollback(); return Response.json({ error: 'No hay asientos registrados para esa zona.' }, { status: 404 }); }
        const protectedCount = rows.filter(row => Number(row.protected) === 1).length;
        if (target < protectedCount) { await connection.rollback(); return Response.json({ error: `La capacidad no puede ser menor a ${protectedCount}: incluye boletos vendidos y apartados activos.` }, { status: 409 }); }
        if (target > rows.length) {
          const used = new Set(rows.filter(row => row.row_label === 'A').map(row => String(row.seat_number)));
          const additions: string[][] = [];
          for (let number = 1; additions.length < target - rows.length; number++) {
            const label = String(number);
            if (used.has(label)) continue;
            used.add(label);
            additions.push([zone, label]);
          }
          const [meta] = await connection.execute<RowDataPacket[]>('SELECT venue_id, section_id, price_amount FROM ticket_seats WHERE event_id = ? AND zone_name = ? LIMIT 1', [id, zone]);
          const args = additions.map(row => [id, meta[0]?.venue_id ?? null, meta[0]?.section_id ?? `zona-${id}`, row[0], 'A', row[1], Number(meta[0]?.price_amount ?? 0)]);
          await connection.query('INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ?', [args]);
        } else if (target < rows.length) {
          const [candidates] = await connection.execute<RowDataPacket[]>(
            `SELECT s.seat_id FROM ticket_seats s LEFT JOIN ticket_order_items i ON i.seat_id = s.seat_id
             WHERE s.event_id = ? AND s.zone_name = ? AND ${seatAvailable} AND i.seat_id IS NULL
             ORDER BY s.seat_id DESC LIMIT ? FOR UPDATE`, [id, zone, rows.length - target],
          );
          if (candidates.length !== rows.length - target) {
            await connection.rollback();
            return Response.json({ error: 'No se puede reducir tanto: algunos asientos disponibles tienen historial de compra.' }, { status: 409 });
          }
          await connection.query('DELETE FROM ticket_seats WHERE seat_id IN (?)', [candidates.map(row => row.seat_id)]);
        }
        await connection.commit();
        return Response.json({ id });
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally { connection.release(); }
    }

    if (action !== 'event' || (id && !validId.test(id))) return invalid();
    const title = field(payload, 'title', 160);
    const artist = field(payload, 'artist', 160);
    const category = field(payload, 'category', 12) as AdminEvent['category'];
    const description = field(payload, 'description', 3000);
    const venue = field(payload, 'venue', 160);
    const city = field(payload, 'city', 100);
    const imageInput = field(payload, 'image', 900);
    const startsAt = new Date(field(payload, 'startsAt', 40));
    if (!title || !artist || !venue || !city || !['Música', 'Teatro', 'Cultura'].includes(category)
      || Number.isNaN(startsAt.getTime()) || (typeof payload.image === 'string' && payload.image.length > 900)) return invalid();
    const image = imageInput ? await resolveCover(imageInput) : '';
    const initial = payload.initialInventory as { zone?: unknown; capacity?: unknown; amount?: unknown } | undefined;
    if (!id && (!initial || typeof initial.zone !== 'string' || !initial.zone.trim() || initial.zone.length > 100
      || typeof initial.capacity !== 'number' || !Number.isInteger(initial.capacity) || initial.capacity < 1 || initial.capacity > 10000
      || typeof initial.amount !== 'number' || !Number.isFinite(initial.amount) || initial.amount < 0 || initial.amount > 99999999.99)) return invalid();

    const db = await getMongoDb();
    const client = await getMongoClient();
    const events = db.collection<EventDoc>('events');
    const venues = db.collection<VenueDoc>('venues');
    const eventId = id || randomUUID();
    const session = client.startSession();
    try {
      const updated = await session.withTransaction(async () => {
        const existing = id ? await events.findOne({ _id: id }, { session }) : null;
        if (id && !existing) return false;
        const venueId = existing?.venueId ?? `recinto-${eventId}`;
        await venues.updateOne({ _id: venueId }, { $set: { name: venue, 'address.city': city } }, { upsert: true, session });
        const fields = {
          title, artists: [{ name: artist }], category, description, startsAt, venueId,
          images: image ? [{ url: image }] : [], updatedAt: new Date(),
        };
        if (id) await events.updateOne({ _id: id }, { $set: fields }, { session });
        else await events.insertOne({ _id: eventId, ...fields, status: 'published' }, { session });
        return true;
      });
      if (!updated) return Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
      if (!id && initial) {
        const seats = Array.from({ length: Number(initial.capacity) }, (_, index) => [eventId, `recinto-${eventId}`, `zona-${eventId}`, String(initial.zone).trim(), 'A', String(index + 1), Number(initial.amount)]);
        try {
          await getTicketSql().query('INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ?', [seats]);
        } catch (error) {
          await events.updateOne({ _id: eventId }, { $set: { status: 'cancelled', updatedAt: new Date() } });
          throw error;
        }
      }
      return Response.json({ id: eventId }, { status: id ? 200 : 201 });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (error instanceof CoverError) return Response.json({ error: error.message }, { status: 422 });
    return failed();
  }
}

export async function DELETE(request: Request) {
  try {
    const account = await getSessionAccount();
    if (account?.rol !== 'Administrador') return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    const payload = await request.json().catch(() => null);
    const id = field(payload && typeof payload === 'object' ? payload : {}, 'id', 80);
    if (!validId.test(id)) return Response.json({ error: 'Revisa los datos del formulario.' }, { status: 400 });
    const sql = getTicketSql();
    const [rows] = await sql.execute<RowDataPacket[]>(
      `SELECT SUM(status = 'SOLD') AS sold, SUM(status = 'HELD' AND COALESCE(payment_grace_until, hold_expires_at) > UTC_TIMESTAMP(3)) AS held
       FROM ticket_seats WHERE event_id = ?`, [id],
    );
    if (Number(rows[0]?.sold ?? 0) > 0 || Number(rows[0]?.held ?? 0) > 0) {
      return Response.json({ error: 'No se puede dar de baja: el evento tiene boletos vendidos o apartados activos.' }, { status: 409 });
    }
    const db = await getMongoDb();
    const result = await db.collection<EventDoc>('events').updateOne({ _id: id, status: { $ne: 'cancelled' } }, { $set: { status: 'cancelled', updatedAt: new Date() } });
    return result.modifiedCount ? Response.json({ id }) : Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
  } catch { return failed(); }
}
