import 'server-only';

import mysql, { type Pool, type PoolConnection, type RowDataPacket } from 'mysql2/promise';

let pool: Pool | undefined;

export function getTicketSql() {
  pool ??= mysql.createPool({
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT) || 4000,
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'ticket_otzo',
    connectTimeout: 8000,
    connectionLimit: 5,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    ssl: { minVersion: 'TLSv1.2' },
  });
  return pool;
}

export async function withTicketTransaction<T>(operation: (db: PoolConnection) => Promise<T>) {
  const db = await getTicketSql().getConnection();
  try {
    await db.query("SET SESSION time_zone = '+00:00'");
    await db.beginTransaction();
    const result = await operation(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback().catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}

export async function lockActiveUser(db: PoolConnection, userId: string | number) {
  const [rows] = await db.execute<RowDataPacket[]>('SELECT estado FROM ticket_users WHERE id = ? AND closed_at IS NULL FOR UPDATE', [userId]);
  return rows[0]?.estado === 'Activo';
}
