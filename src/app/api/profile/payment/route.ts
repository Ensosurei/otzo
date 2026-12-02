import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { describeDemoCard } from '@/lib/demo-cards';
import { getTicketSql, lockActiveUser, withTicketTransaction } from '@/lib/ticket-sql';

const headers = { 'Cache-Control': 'no-store' };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

export async function GET() {
  try {
    const account = await getSessionAccount();
    if (!account) return json({ error: 'Inicia sesión para continuar.' }, 401);
    const [rows] = await getTicketSql().execute<RowDataPacket[]>(
      'SELECT card_id FROM ticket_payment_preferences WHERE user_id = ?', [account.id],
    );
    return json({ cardId: rows[0]?.card_id ?? null });
  } catch {
    return json({ error: 'No pudimos consultar tu método de pago.' }, 503);
  }
}

export async function PUT(request: Request) {
  try {
    const account = await getSessionAccount();
    if (!account) return json({ error: 'Inicia sesión para continuar.' }, 401);
    const payload = await request.json().catch(() => null);
    if (!payload || (payload.cardId !== null && !describeDemoCard(payload.cardId))) {
      return json({ error: 'Ese método de pago no está disponible.' }, 400);
    }
    const saved = await withTicketTransaction(async db => {
      if (!await lockActiveUser(db, account.id)) return false;
      if (payload.cardId === null) {
        await db.execute('DELETE FROM ticket_payment_preferences WHERE user_id = ?', [account.id]);
      } else {
        await db.execute(
          'INSERT INTO ticket_payment_preferences (user_id, card_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE card_id = VALUES(card_id)',
          [account.id, payload.cardId],
        );
      }
      return true;
    });
    if (!saved) return json({ error: 'Inicia sesión para continuar.' }, 401);
    return json({ cardId: payload.cardId });
  } catch {
    return json({ error: 'No pudimos actualizar tu método de pago.' }, 503);
  }
}
