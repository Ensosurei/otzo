import 'server-only';

import type { RowDataPacket } from 'mysql2/promise';
import { withTicketTransaction } from '@/lib/ticket-sql';

export class InventoryConflict extends Error {}

export async function configureZone(eventId: string, venueId: string | null, sectionId: string | null, zone: string, capacity: number, amount: number) {
  await withTicketTransaction(async db => {
    const [seats] = await db.execute<RowDataPacket[]>(
      `SELECT CAST(seat_id AS CHAR) AS id, row_label AS rowLabel, seat_number AS seatNumber, status
       FROM ticket_seats WHERE event_id = ? AND zone_name = ? ORDER BY seat_id FOR UPDATE`,
      [eventId, zone],
    );
    const change = capacity - seats.length;
    if (change < 0) {
      const [references] = await db.execute<RowDataPacket[]>(
        `SELECT DISTINCT CAST(i.seat_id AS CHAR) AS id
         FROM ticket_order_items i JOIN ticket_seats s ON s.seat_id = i.seat_id
         WHERE s.event_id = ? AND s.zone_name = ?`,
        [eventId, zone],
      );
      const used = new Set(references.map(item => item.id));
      const removable = seats.filter(seat => seat.status === 'AVAILABLE' && !used.has(seat.id)).reverse();
      if (removable.length < -change) {
        throw new InventoryConflict('El aforo no puede ser menor que el número de asientos apartados, vendidos o vinculados a órdenes.');
      }
      await db.query('DELETE FROM ticket_seats WHERE seat_id IN (?)', [removable.slice(0, -change).map(seat => seat.id)]);
    }
    if (change > 0) {
      const numbers = new Set(seats.filter(seat => seat.rowLabel === 'A').map(seat => seat.seatNumber));
      const newSeats = [];
      let number = 1;
      while (newSeats.length < change) {
        if (!numbers.has(String(number))) newSeats.push([eventId, venueId, sectionId, zone, 'A', String(number), amount]);
        number++;
      }
      for (let offset = 0; offset < newSeats.length; offset += 500) {
        await db.query(
          'INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ?',
          [newSeats.slice(offset, offset + 500)],
        );
      }
    }
    await db.execute(
      "UPDATE ticket_seats SET price_amount = ? WHERE event_id = ? AND zone_name = ? AND status <> 'SOLD'",
      [amount, eventId, zone],
    );
  });
}
