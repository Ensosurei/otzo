export type EventCategory = 'Música' | 'Teatro' | 'Cultura';

export interface EventSeat {
  id: string;
  label: string;
  rowLabel: string;
  number: string;
  amount: number;
  available: boolean;
}

export interface ZonePrice {
  zone: string;
  amount: number;
  available?: number;
  capacity?: number;
}

export function zoneAvailability(price: ZonePrice) {
  return price.capacity ? `${Math.round(100 * (price.available ?? 0) / price.capacity)}% libre` : 'Sin dato de ocupación';
}

export function preferredZone(prices: ZonePrice[], requested?: string | null) {
  return prices.find(item => item.zone === requested)?.zone
    ?? prices.find(item => item.zone === 'General B' && (item.available ?? 0) > 0)?.zone
    ?? prices.find(item => (item.available ?? 0) > 0)?.zone
    ?? prices[0]?.zone
    ?? '';
}

export async function readSeats(event: string, zone: string, signal?: AbortSignal): Promise<EventSeat[]> {
  const params = new URLSearchParams({ evento: event, zona: zone });
  const response = await fetch(`/api/events/seats?${params}`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('Inventario no disponible.');
  return response.json();
}

export interface TicketEvent {
  id: string;
  seriesId?: string;
  title: string;
  artist: string;
  category: EventCategory;
  date: string;
  startsAt?: number;
  venue: string;
  city: string;
  description: string;
  image: string;
  prices: ZonePrice[];
  available: number;
  isDemo?: boolean;
  inventoryUnavailable?: boolean;
  catalogLimited?: boolean;
}

export function groupByConcert<T extends { id: string; seriesId?: string }>(events: readonly T[]) {
  const concerts = new Map<string, T[]>();
  for (const event of events) {
    const id = event.seriesId ?? event.id;
    const dates = concerts.get(id) ?? [];
    dates.push(event);
    concerts.set(id, dates);
  }
  return concerts;
}

export const fallbackEventImage = 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=85';

let catalogSnapshot: { events: TicketEvent[]; expiresAt: number } | undefined;

export function invalidateCatalog() {
  catalogSnapshot = undefined;
}

export async function getEvents(refresh = false): Promise<TicketEvent[]> {
  if (!refresh && catalogSnapshot && catalogSnapshot.expiresAt > Date.now()) return catalogSnapshot.events;
  try {
    const response = await fetch('/api/events', { cache: 'no-store' });
    if (response.ok) {
      const events = await response.json() as TicketEvent[];
      catalogSnapshot = { events, expiresAt: Date.now() + (events.some(item => item.inventoryUnavailable || item.catalogLimited) ? 5000 : 60_000) };
      return events;
    }
  } catch {
    // Keep the last successful catalog available during a temporary interruption.
  }
  if (catalogSnapshot) return catalogSnapshot.events.map(event => ({ ...event, inventoryUnavailable: true, catalogLimited: true }));
  throw new Error('No pudimos cargar los eventos.');
}

export async function getEvent(id: string): Promise<TicketEvent | null> {
  const events = await getEvents();
  return events.find((event) => event.id === id) ?? null;
}

export const money = (amount: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);
