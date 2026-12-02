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
      db.collection<EventDoc>('events').find({}).sort({ startsAt: 1 }).toArray(),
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
      return updated ? Response.json({ id: eventId }, { status: id ? 200 : 201 }) : Response.json({ error: 'Evento no encontrado.' }, { status: 404 });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (error instanceof CoverError) return Response.json({ error: error.message }, { status: 422 });
    return failed();
  }
}
