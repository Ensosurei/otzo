import type { RowDataPacket } from 'mysql2';
import { getMongoDb } from '@/lib/mongodb';
import { fallbackEventImage, type TicketEvent } from '@/lib/ticket-data';
import { getTicketSql } from '@/lib/ticket-sql';
import { seatAvailable } from '@/lib/seat-availability';

type EventSummary = Omit<TicketEvent, 'prices' | 'available' | 'inventoryUnavailable' | 'catalogLimited'>;
interface CatalogEvent {
  _id: string;
  title: string;
  artists?: { name: string }[];
  category?: TicketEvent['category'];
  startsAt: Date;
  venueId: string;
  description?: string;
  images?: { url: string }[];
  isDemo?: boolean;
}
interface Venue { _id: string; name: string; address?: { city?: string } }
const date = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mazatlan' });
let lastStored = '';

async function fullCatalog(): Promise<EventSummary[]> {
  const db = await getMongoDb();
  const events = await db.collection<CatalogEvent>('events').find({ status: 'published' }).sort({ startsAt: 1 }).toArray();
  if (!events.length) return [];
  const venues = await db.collection<Venue>('venues').find({ _id: { $in: events.map(event => event.venueId) } }).toArray();
  const byId = new Map(venues.map(venue => [venue._id, venue]));
  return events.map(event => {
    const venue = byId.get(event.venueId);
    return {
      id: event._id, title: event.title, artist: event.artists?.map(artist => artist.name).join(', ') || '',
      category: event.category || 'Música', date: date.format(new Date(event.startsAt)), venue: venue?.name || '',
      city: venue?.address?.city || '', description: event.description || '', image: event.images?.[0]?.url || fallbackEventImage,
      isDemo: event.isDemo === true,
    };
  });
}

async function cachedCatalog(): Promise<EventSummary[]> {
  const [rows] = await getTicketSql().query<RowDataPacket[]>('SELECT catalog FROM ticket_catalog_cache WHERE id = 1');
  if (!rows[0]) throw new Error('No catalog snapshot');
  return JSON.parse(rows[0].catalog);
}

async function storeSnapshot(catalog: EventSummary[], observedAt: number) {
  const snapshot = JSON.stringify(catalog.map(event => ({ ...event, description: '', image: '' })));
  if (lastStored === snapshot) return;
  await getTicketSql().execute(
    'INSERT INTO ticket_catalog_cache (id, catalog, observed_at) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE catalog = IF(VALUES(observed_at) >= observed_at, VALUES(catalog), catalog), observed_at = GREATEST(VALUES(observed_at), observed_at)',
    [snapshot, observedAt],
  );
  lastStored = snapshot;
}

export async function GET() {
  try {
    let catalog: EventSummary[];
    let catalogLimited = false;
    const observedAt = Date.now();
    try {
      catalog = await fullCatalog();
    } catch {
      catalog = await cachedCatalog();
      catalogLimited = true;
    }
    const snapshot = catalogLimited ? Promise.resolve() : storeSnapshot(catalog, observedAt).catch(() => {});
    let inventory: RowDataPacket[] = [];
    let inventoryUnavailable = false;
    if (catalog.length) {
      try {
        [inventory] = await getTicketSql().query<RowDataPacket[]>(
          `SELECT event_id, zone_name, COALESCE(MIN(CASE WHEN ${seatAvailable} THEN price_amount END), MIN(price_amount)) AS price,
           SUM(${seatAvailable}) AS available, COUNT(*) AS capacity FROM ticket_seats
           WHERE event_id IN (?) GROUP BY event_id, zone_name`,
          [catalog.map(event => event.id)],
        );
      } catch {
        inventoryUnavailable = true;
      }
    }
    await snapshot;

    const events: TicketEvent[] = catalog.map(event => {
      const zones = inventory.filter(row => row.event_id === event.id);
      return {
        ...event, catalogLimited, inventoryUnavailable,
        prices: zones.map(row => ({ zone: row.zone_name, amount: Number(row.price), available: Number(row.available), capacity: Number(row.capacity) })),
        available: zones.reduce((sum, row) => sum + Number(row.available), 0),
      };
    });
    return Response.json(events, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'El calendario de eventos no está disponible en este momento.' }, { status: 503 });
  }
}
