export type EventCategory = 'Música' | 'Teatro' | 'Cultura';

export interface EventSeat {
  id: string;
  label: string;
  amount: number;
  available: boolean;
}

export async function readSeats(event: string, zone: string, signal?: AbortSignal): Promise<EventSeat[]> {
  const params = new URLSearchParams({ evento: event, zona: zone });
  const response = await fetch(`/api/events/seats?${params}`, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('Inventario no disponible.');
  return response.json();
}

export interface TicketEvent {
  id: string;
  title: string;
  artist: string;
  category: EventCategory;
  date: string;
  venue: string;
  city: string;
  description: string;
  image: string;
  prices: { zone: string; amount: number; available?: number; capacity?: number }[];
  available: number;
}

export const sampleEvents: TicketEvent[] = [
  {
    id: 'black-parade',
    title: '“LONG LIVE” THE BLACK PARADE',
    artist: 'My Chemical Romance',
    category: 'Música',
    date: '13 FEB',
    venue: 'Estadio GNP Seguros',
    city: 'Ciudad de México',
    description: 'Una noche con My Chemical Romance para celebrar The Black Parade en el Estadio GNP Seguros.',
    image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=85',
    prices: [
      { zone: 'General A', amount: 2400 },
      { zone: 'General B', amount: 1500 },
      { zone: 'Grada preferente', amount: 1800 },
      { zone: 'Grada general', amount: 1100 },
    ],
    available: 11520,
  },
  {
    id: 'fall-out-boy',
    title: 'SO MUCH FOR (TOUR) DUST',
    artist: 'Fall Out Boy',
    category: 'Música',
    date: '21 NOV',
    venue: 'Estadio GNP Seguros',
    city: 'Ciudad de México',
    description: 'Fall Out Boy llega a la Ciudad de México con un show lleno de energía.',
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85',
    prices: [
      { zone: 'General A', amount: 2200 },
      { zone: 'General B', amount: 1450 },
      { zone: 'Grada preferente', amount: 1750 },
      { zone: 'Grada general', amount: 950 },
    ],
    available: 8400,
  },
  {
    id: 'noche-de-teatro',
    title: 'Una noche de teatro',
    artist: 'Compañía Nacional de Teatro',
    category: 'Teatro',
    date: '08 DIC',
    venue: 'Teatro de la Ciudad',
    city: 'Ciudad de México',
    description: 'Una puesta en escena para compartir y disfrutar en familia.',
    image: 'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=85',
    prices: [{ zone: 'Preferente', amount: 680 }, { zone: 'General', amount: 420 }],
    available: 960,
  },
];

let catalogSnapshot: { events: TicketEvent[]; expiresAt: number } | undefined;

async function loadCatalog(): Promise<TicketEvent[]> {
  if (catalogSnapshot && catalogSnapshot.expiresAt > Date.now()) return catalogSnapshot.events;
  try {
    const response = await fetch('/api/events', { cache: 'no-store' });
    if (response.ok) {
      const events = await response.json() as TicketEvent[];
      catalogSnapshot = { events, expiresAt: Date.now() + 60_000 };
      return events;
    }
  } catch {
    // Use the example catalog when the live catalog is unavailable.
  }
  return sampleEvents;
}

export async function getEvents(): Promise<TicketEvent[]> {
  let events = await loadCatalog();
  if (typeof window !== 'undefined') {
    const edits = JSON.parse(localStorage.getItem('ticket_otso_event_edits') || '{}') as Record<string, Partial<TicketEvent>>;
    events = events.map((event) => ({ ...event, ...edits[event.id] }));
  }
  return events;
}

export async function getEvent(id: string): Promise<TicketEvent> {
  const events = await getEvents();
  return events.find((event) => event.id === id) || events[0] || sampleEvents[0];
}

export const money = (amount: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(amount);
