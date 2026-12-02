import type { EventCategory } from '@/lib/ticket-data';

export interface AdminEvent {
  id: string;
  title: string;
  artist: string;
  category: EventCategory;
  description: string;
  startsAt: string;
  venue: string;
  city: string;
  image: string;
  prices: { zone: string; amount: number; available: number; capacity: number }[] | null;
}
