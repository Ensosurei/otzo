import { randomUUID } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getMongoClient, getMongoDb } from '@/lib/mongodb';
import { getTicketSql } from '@/lib/ticket-sql';
import { maxSeatPrice, maxZoneCapacity, type AdminEvent } from '@/lib/admin-event';
import { CoverError, resolveCover } from '@/lib/resolve-cover';
import { seatAvailable } from '@/lib/seat-availability';
import { configureZone, copyFunctionInventory, InventoryConflict } from '@/lib/event-inventory';
import type { ClientSession, Collection } from 'mongodb';
import sections from '@/lib/stadium-sections.json';

interface EventDoc {
  _id: string;
  seriesId?: string;
  scheduleRevision?: number;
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

const retiredStatuses = ['archived', 'cancelled'];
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
      db.collection<EventDoc>('events').find(summary ? {} : { status: { $nin: retiredStatuses } }).sort({ startsAt: 1 }).toArray(),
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
        id: event._id, seriesId: event.seriesId, title: event.title ?? '', artist: event.artists?.map(artist => artist.name).join(', ') ?? '',
        category: event.category ?? 'Música', description: event.description ?? '',
        startsAt: startsAt && !Number.isNaN(startsAt.getTime()) ? startsAt.toISOString() : '',
        venue: venue?.name ?? '', city: venue?.address?.city ?? '', image: event.images?.[0]?.url ?? '',
        prices: inventory ? inventoryByEvent.get(event._id) ?? [] : null, archived: retiredStatuses.some(status => status === event.status),
        published: event.status === 'published',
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

function validInventory(capacity: unknown, amount: unknown) {
  return typeof capacity === 'number' && Number.isSafeInteger(capacity) && capacity >= 0 && capacity <= maxZoneCapacity
    && typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && amount <= maxSeatPrice;
}

function concertDates(seriesId: string) {
  return { $or: [{ _id: seriesId }, { seriesId }] };
}

class DuplicateFunction extends Error {}

async function checkFunctionDate(events: Collection<EventDoc>, seriesId: string, startsAt: Date, id: string, session: ClientSession) {
  await events.updateOne({ _id: seriesId }, { $inc: { scheduleRevision: 1 } }, { session });
  const duplicate = await events.findOne({
    ...concertDates(seriesId), _id: { $ne: id }, startsAt, status: { $nin: retiredStatuses },
  }, { session, projection: { _id: 1 } });
  if (duplicate) throw new DuplicateFunction();
}

async function addFunction(sourceId: string, startsAt: Date) {
  const client = await getMongoClient();
  const db = await getMongoDb();
  const events = db.collection<EventDoc>('events');
  const venues = db.collection<VenueDoc>('venues');
  const id = randomUUID();
  const venueId = `recinto-${id}`;
  const created = await client.withSession(session => session.withTransaction(async () => {
    const source = await events.findOne({ _id: sourceId, status: 'published' }, { session });
    if (!source?.venueId) return false;
    const venue = await venues.findOne({ _id: source.venueId }, { session });
    if (!venue) return false;
    const seriesId = source.seriesId ?? source._id;
    await checkFunctionDate(events, seriesId, startsAt, id, session);
    await venues.insertOne({ ...venue, _id: venueId }, { session });
    await events.insertOne({
      ...source, _id: id, seriesId, startsAt, venueId,
      scheduleRevision: 0, status: 'pending_inventory', updatedAt: new Date(),
    }, { session });
    return true;
  }));
  if (!created) return Response.json({ error: 'Selecciona una función publicada como punto de partida.' }, { status: 404 });
  try {
    if (await copyFunctionInventory(sourceId, id, venueId)) {
      const published = await events.updateOne({ _id: id, status: 'pending_inventory' }, { $set: { status: 'published' } });
      if (published.modifiedCount) return Response.json({ id }, { status: 201, headers: noStore });
    }
  } catch {
    // Keep the new function available in management for recovery.
  }
  return Response.json({ id, error: 'La función quedó sin publicar. Revisa el aforo y la tarifa para publicarla.' }, { status: 503 });
}

export async function DELETE(request: Request) {
  try {
    const account = await getSessionAccount();
    if (account?.rol !== 'Administrador') {
      return Response.json({ error: 'Acceso restringido.' }, { status: account ? 403 : 401 });
    }
    const id = new URL(request.url).searchParams.get('evento') ?? '';
    if (!validId.test(id)) return Response.json({ error: 'Selecciona un evento.' }, { status: 400 });
    const db = await getMongoDb();
    const result = await db.collection<EventDoc>('events').updateOne(
      { _id: id }, { $set: { status: 'archived', updatedAt: new Date() } },
    );
    return result.matchedCount ? Response.json({ id }, { headers: noStore })
      : Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
  } catch {
    return failed();
  }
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
    if (action === 'function') {
      const startsAt = new Date(field(payload, 'startsAt', 40));
      if (!validId.test(id) || Number.isNaN(startsAt.getTime())) return invalid();
      return await addFunction(id, startsAt);
    }
    if (action === 'inventory') {
      const zone = field(payload, 'zone', 100);
      const { capacity, amount } = payload;
      if (!validId.test(id) || !zone || !validInventory(capacity, amount)) return invalid();
      const db = await getMongoDb();
      const events = db.collection<EventDoc>('events');
      const event = await events.findOne({ _id: id, status: { $nin: retiredStatuses } });
      if (!event) return Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
      const section = sections.find(value => value.name === zone);
      if (!section) {
        const [existing] = await getTicketSql().execute<RowDataPacket[]>(
          'SELECT section_id FROM ticket_seats WHERE event_id = ? AND zone_name = ? LIMIT 1', [id, zone],
        );
        if (!existing[0]) return invalid();
        await configureZone(id, event.venueId ?? null, existing[0].section_id, zone, capacity, amount);
      } else {
        await configureZone(id, event.venueId ?? null, section.id, section.name, capacity, amount);
      }
      if (capacity > 0 && event.status === 'pending_inventory') {
        await events.updateOne({ _id: id, status: 'pending_inventory' }, { $set: { status: 'published', updatedAt: new Date() } });
      }
      return Response.json({ id }, { headers: noStore });
    }
    if (action === 'price') {
      const zone = field(payload, 'zone', 100);
      const amount = payload.amount;
      if (!validId.test(id) || !zone || typeof amount !== 'number' || !Number.isFinite(amount)
        || amount < 0 || amount > maxSeatPrice) return invalid();
      const db = await getMongoDb();
      if (!await db.collection<EventDoc>('events').findOne({ _id: id, status: { $nin: retiredStatuses } })) {
        return Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
      }
      const [result] = await getTicketSql().execute<ResultSetHeader>(
        `UPDATE ticket_seats SET price_amount = ? WHERE event_id = ? AND zone_name = ? AND ${seatAvailable}`,
        [amount, id, zone],
      );
      return result.affectedRows ? Response.json({ id }) : Response.json({ error: 'No hay asientos disponibles en esta zona.' }, { status: 409 });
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
    const initialZone = sections.find(section => section.name === field(payload, 'initialZone', 100));
    const { capacity, amount } = payload;
    if (!title || !artist || !venue || !city || !['Música', 'Teatro', 'Cultura'].includes(category)
      || Number.isNaN(startsAt.getTime()) || (typeof payload.image === 'string' && payload.image.length > 900)) return invalid();
    if (!id && (!initialZone || !validInventory(capacity, amount) || capacity === 0)) return invalid();
    const image = imageInput ? await resolveCover(imageInput) : '';

    const db = await getMongoDb();
    const client = await getMongoClient();
    const events = db.collection<EventDoc>('events');
    const venues = db.collection<VenueDoc>('venues');
    const eventId = id || randomUUID();
    const session = client.startSession();
    try {
      const inventoryVenue = await session.withTransaction(async () => {
        const existing = id ? await events.findOne({ _id: id, status: { $nin: retiredStatuses } }, { session }) : null;
        if (id && !existing) return null;
        const seriesId = existing?.seriesId ?? eventId;
        if (existing) await checkFunctionDate(events, seriesId, startsAt, eventId, session);
        const venueId = existing?.venueId ?? `recinto-${eventId}`;
        await venues.updateOne({ _id: venueId }, { $set: { name: venue, 'address.city': city } }, { upsert: true, session });
        const details = {
          title, artists: [{ name: artist }], category, description,
          images: image ? [{ url: image }] : [], updatedAt: new Date(),
        };
        if (id) {
          await events.updateMany({ ...concertDates(seriesId), status: { $nin: retiredStatuses } }, { $set: details }, { session });
          await events.updateOne({ _id: id }, { $set: { startsAt, venueId } }, { session });
        } else {
          await events.insertOne({ _id: eventId, ...details, startsAt, venueId, status: 'pending_inventory' }, { session });
        }
        return venueId;
      });
      if (!inventoryVenue) return Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
      if (!id && initialZone) {
        try {
          await configureZone(eventId, inventoryVenue, initialZone.id, initialZone.name, capacity, amount);
          await events.updateOne({ _id: eventId, status: 'pending_inventory' }, { $set: { status: 'published' } });
        } catch {
          return Response.json({ id: eventId, error: 'El evento quedó sin publicar. Guarda el aforo y la tarifa para publicarlo.' }, { status: 503 });
        }
      }
      return Response.json({ id: eventId }, { status: id ? 200 : 201 });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (error instanceof DuplicateFunction) return Response.json({ error: 'Ya hay una función en esa fecha y hora.' }, { status: 409 });
    if (error instanceof CoverError) return Response.json({ error: error.message }, { status: 422 });
    if (error instanceof InventoryConflict) return Response.json({ error: error.message }, { status: 409 });
    return failed();
  }
}
