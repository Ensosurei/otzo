import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount, sessionCookie } from '@/lib/auth-session';
import { withTicketTransaction } from '@/lib/ticket-sql';

const headers = { 'Cache-Control': 'no-store' };

export async function DELETE(request: Request) {
  try {
    const account = await getSessionAccount();
    if (!account) return NextResponse.json({ error: 'Inicia sesión para continuar.' }, { status: 401, headers });
    if (account.rol !== 'Cliente') return NextResponse.json({ error: 'Esta opción es para cuentas de cliente.' }, { status: 403, headers });
    const data = await request.json().catch(() => null);
    if (data?.confirmed !== true || typeof data.password !== 'string' || !data.password || Buffer.byteLength(data.password, 'utf8') > 72) {
      return NextResponse.json({ error: 'Confirma la baja e ingresa tu contraseña.' }, { status: 400, headers });
    }

    const removed = await withTicketTransaction(async db => {
      const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT password_hash FROM ticket_users WHERE id = ? AND estado = 'Activo' AND rol = 'Cliente' AND closed_at IS NULL FOR UPDATE",
        [account.id],
      );
      if (!rows[0] || !await bcrypt.compare(data.password, rows[0].password_hash)) return false;
      const user = String(account.id);
      await db.execute("UPDATE ticket_users SET estado = 'Inactivo', closed_at = UTC_TIMESTAMP(3) WHERE id = ?", [account.id]);
      await db.execute("UPDATE ticket_orders SET status = 'CANCELLED' WHERE user_id = ? AND status IN ('RESERVED','PAYMENT_RETRY')", [user]);
      await db.execute(
        `UPDATE ticket_seats SET status = 'AVAILABLE', held_by_user_id = NULL, hold_order_id = NULL,
         held_at = NULL, hold_expires_at = NULL, payment_grace_until = NULL WHERE held_by_user_id = ? AND status = 'HELD'`, [user],
      );
      await db.execute('DELETE FROM ticket_selection_windows WHERE user_id = ?', [account.id]);
      await db.execute('DELETE FROM ticket_payment_preferences WHERE user_id = ?', [account.id]);
      await db.execute('DELETE FROM ticket_sessions WHERE user_id = ?', [account.id]);
      return true;
    });
    if (!removed) return NextResponse.json({ error: 'La contraseña no es correcta.' }, { status: 403, headers });
    const response = new NextResponse(null, { status: 204, headers });
    response.cookies.set(sessionCookie, '', { path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production', maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ error: 'No pudimos eliminar tu cuenta. Inténtalo de nuevo.' }, { status: 503, headers });
  }
}
