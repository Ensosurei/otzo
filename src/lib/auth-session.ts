import 'server-only';

import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { lockActiveUser, withTicketTransaction } from '@/lib/ticket-sql';

export const sessionCookie = 'otzo_session';
export const sessionSeconds = 7 * 24 * 60 * 60;
const accountFields = 'id, nombre, correo, username, rol, estado';
const dummyHash = '$2b$10$abcdefghijklmnopqrstuudH/HN2fE7ESdsP0cOkvRJ2iKNoT8.C.';

interface Account extends RowDataPacket {
  id: number;
  nombre: string;
  correo: string;
  username: string;
  rol: 'Administrador' | 'Cliente' | 'Auditor' | 'Capturista';
  estado: 'Activo' | 'Inactivo';
}

let pool: Pool | undefined;

function authDb() {
  pool ??= mysql.createPool({
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT) || 4000,
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'ticket_otzo',
    connectTimeout: 5000,
    ssl: { minVersion: 'TLSv1.2' },
  });
  return pool;
}

function digest(token: string) {
  return createHash('sha256').update(token).digest();
}

export async function registerCustomer(input: { nombre: string; correo: string; username: string; password: string }) {
  const hash = await bcrypt.hash(input.password, 12);
  await authDb().execute(
    `INSERT INTO ticket_users (nombre, correo, username, password_hash, rol, estado)
     VALUES (?, ?, ?, ?, 'Cliente', 'Activo')`,
    [input.nombre, input.correo, input.username, hash],
  );
}

export async function authenticate(identifier: string, password: string) {
  const [rows] = await authDb().execute<(Account & { password_hash: string })[]>(
    `SELECT ${accountFields}, password_hash FROM ticket_users
     WHERE (correo = ? OR username = ?) AND closed_at IS NULL LIMIT 2`,
    [identifier, identifier],
  );
  const row = rows.length === 1 ? rows[0] : undefined;
  const valid = await bcrypt.compare(password, row?.password_hash ?? dummyHash);
  if (!valid || row?.estado !== 'Activo') return null;

  const { id, nombre, correo, username, rol, estado } = row;
  return { id, nombre, correo, username, rol, estado };
}

export async function startSession(userId: number) {
  const token = randomBytes(32).toString('base64url');
  await withTicketTransaction(async db => {
    if (!await lockActiveUser(db, userId)) throw new Error('ACCOUNT_INACTIVE');
    await db.execute('DELETE FROM ticket_sessions WHERE user_id = ? AND expires_at <= UTC_TIMESTAMP()', [userId]);
    await db.query(
      'INSERT INTO ticket_sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? SECOND)',
      [digest(token), userId, sessionSeconds],
    );
  });
  return token;
}

async function currentToken() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export async function getSessionAccount() {
  const token = await currentToken();
  if (!token) return null;
  const [rows] = await authDb().execute<Account[]>(
    `SELECT u.${accountFields.split(', ').join(', u.')} FROM ticket_sessions AS s
     INNER JOIN ticket_users AS u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.estado = 'Activo' AND u.closed_at IS NULL`,
    [digest(token)],
  );
  return rows[0] ?? null;
}

export async function revokeSession() {
  const token = await currentToken();
  if (token) {
    await authDb().execute('DELETE FROM ticket_sessions WHERE token_hash = ?', [digest(token)]);
  }
}
