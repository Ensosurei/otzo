export const maxTicketsPerEvent = 10;

export type OrderStatus = 'RESERVED' | 'PAYMENT_RETRY' | 'PAID' | 'EXPIRED' | 'CANCELLED';

export interface PurchasedEvent {
  title: string;
  artist: string;
  image: string;
  venue: string;
  city: string;
  startsAt: number | null;
}

export interface TicketOrder {
  code: string;
  eventId: string;
  status: OrderStatus;
  selectionExpiresAt: number;
  expiresAt: number;
  purchasedAt: number | null;
  total: number;
  seats: { id: string; label: string; zone: string; amount: number }[];
  ticketsReady: boolean;
  event?: PurchasedEvent;
}

const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Mazatlan' });
export function ticketDateTime(time: number) {
  return dateTime.format(time);
}
