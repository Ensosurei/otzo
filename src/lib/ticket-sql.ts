import 'server-only';

import mysql, { type Pool } from 'mysql2/promise';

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
