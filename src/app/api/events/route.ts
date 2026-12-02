import type { RowDataPacket } from 'mysql2';
import { getMongoDb } from '@/lib/mongodb';
import { fallbackEventImage, type TicketEvent } from '@/lib/ticket-data';
import { getTicketSql } from '@/lib/ticket-sql';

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

interface Venue {
  _id: string;
  name: string;
  address?: { city?: string };
}

interface InventoryRow extends RowDataPacket {
  event_id: string;
  zone_name: string;
  price: string;
  available: number | string;
  capacity: number | string;
}

export async function GET() {
  try {
    const db = await getMongoDb();
    const events = await db.collection<CatalogEvent>('events')
      .find({ status: 'published' }).sort({ startsAt: 1 }).toArray();
    if (!events.length) return Response.json([]);

    const venues = await db.collection<Venue>('venues')
      .find({ _id: { $in: events.map(event => event.venueId) } }).toArray();
    const venueById = new Map(venues.map(venue => [venue._id, venue]));

    let inventory: InventoryRow[] = [];
    try {
      [inventory] = await getTicketSql().query<InventoryRow[]>(
        `SELECT event_id, zone_name, COALESCE(MIN(CASE WHEN status = 'AVAILABLE' THEN price_amount END), MIN(price_amount)) AS price,
          SUM(status = 'AVAILABLE') AS available, COUNT(*) AS capacity
          FROM ticket_seats WHERE event_id IN (?) GROUP BY event_id, zone_name`,
        [events.map(event => event._id)],
      );
    } catch {
      // MongoDB can still serve the catalog while TiDB is unavailable.
    }

    const catalog: TicketEvent[] = events.map(event => {
      const venue = venueById.get(event.venueId);
      const zones = inventory.filter(row => row.event_id === event._id);
      return {
        id: event._id,
        title: event.title,
        artist: event.artists?.map(artist => artist.name).join(', ') || '',
        category: event.category || 'Música',
        date: new Intl.DateTimeFormat('es-MX', {
          day: 'numeric', month: 'short', timeZone: 'America/Mazatlan',
        }).format(new Date(event.startsAt)),
        venue: venue?.name || '',
        city: venue?.address?.city || '',
        description: event.description || '',
        image: event.images?.[0]?.url || fallbackEventImage,
        isDemo: event.isDemo === true,
        prices: zones.map(row => ({
          zone: row.zone_name, amount: Number(row.price), available: Number(row.available), capacity: Number(row.capacity),
        })),
        available: zones.reduce((sum, row) => sum + Number(row.available), 0),
      };
    });
    return Response.json(catalog);
  } catch {
    return Response.json({ error: 'Catálogo temporalmente no disponible.' }, { status: 503 });
  }
}
