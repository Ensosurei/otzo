export type OrderStatus = 'RESERVED' | 'PAYMENT_RETRY' | 'PAID' | 'EXPIRED' | 'CANCELLED';

export interface TicketOrder {
  code: string;
  eventId: string;
  status: OrderStatus;
  expiresAt: number;
  total: number;
  seats: { id: string; label: string; zone: string; amount: number }[];
  ticketsReady: boolean;
}
