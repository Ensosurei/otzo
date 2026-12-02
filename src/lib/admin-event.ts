import type { EventCategory } from '@/lib/ticket-data';

export const maxZoneCapacity = 5000;
export const maxSeatPrice = 99999999.99;

export interface AdminEvent {
  id: string;
  seriesId?: string;
  title: string;
  artist: string;
  category: EventCategory;
  description: string;
  startsAt: string;
  venue: string;
  city: string;
  image: string;
  archived?: boolean;
  published?: boolean;
  prices: { zone: string; amount: number; available: number; capacity: number }[] | null;
}
