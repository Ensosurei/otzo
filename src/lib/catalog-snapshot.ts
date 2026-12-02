import 'server-only';

import type { RowDataPacket } from 'mysql2';
import { getTicketSql } from '@/lib/ticket-sql';
import type { TicketEvent } from '@/lib/ticket-data';

export type EventSummary = Omit<TicketEvent, 'prices' | 'available' | 'inventoryUnavailable' | 'catalogLimited'>;

export async function cachedCatalog(): Promise<EventSummary[]> {
  const [rows] = await getTicketSql().query<RowDataPacket[]>('SELECT catalog FROM ticket_catalog_cache WHERE id = 1');
  if (!rows[0]) throw new Error('No catalog snapshot');
  return JSON.parse(rows[0].catalog);
}
