import 'server-only';

import { BSON } from 'mongodb';
import { gzipSync } from 'node:zlib';
import type { RowDataPacket } from 'mysql2/promise';
import { getMongoDb } from '@/lib/mongodb';
import { getTicketSql } from '@/lib/ticket-sql';

const tables = ['ticket_seats', 'ticket_orders', 'ticket_order_items', 'ticket_payment_attempts'];
const collections = ['events', 'venues', 'seat_maps', 'tickets'];
const maxRows = 10_000;
const maxBytes = 4 * 1024 * 1024;

export class BackupLimitError extends Error {}

function sqlValue(value: unknown): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (Buffer.isBuffer(value)) return `X'${value.toString('hex')}'`;
  if (typeof value === 'string') return `CONVERT(X'${Buffer.from(value).toString('hex')}' USING utf8mb4)`;
  throw new Error('Unsupported value in SQL backup');
}

function quoted(identifier: string) {
  return '\x60' + identifier.replaceAll('\x60', '\x60\x60') + '\x60';
}

async function inventoryDump() {
  const connection = await getTicketSql().getConnection();
  const dump = ['-- Ticket OTZO | Inventario y órdenes\n', "SET time_zone = '+00:00';\n"];
  let size = 0;
  try {
    await connection.query("SET SESSION time_zone = '+00:00'");
    await connection.beginTransaction();
    for (const table of tables) {
      const [schema] = await connection.query<RowDataPacket[]>(`SHOW CREATE TABLE ${quoted(table)}`);
      if (!schema[0]?.['Create Table']) throw new Error('Missing table schema');
      const [rows, fields] = await connection.query<RowDataPacket[]>(`SELECT * FROM ${quoted(table)} LIMIT ${maxRows + 1}`);
      if (rows.length > maxRows) throw new BackupLimitError();
      dump.push(`${schema[0]['Create Table']};\n`);
      const columns = fields.map(field => field.name);
      const prefix = `INSERT INTO ${quoted(table)} (${columns.map(quoted).join(', ')}) VALUES `;
      for (let start = 0; start < rows.length; start += 100) {
        const tuples = rows.slice(start, start + 100).map(row => `(${columns.map(column => sqlValue(row[column])).join(', ')})`);
        const statement = prefix + tuples.join(',\n') + ';\n';
        size += Buffer.byteLength(statement);
        if (size > maxBytes * 4) throw new BackupLimitError();
        dump.push(statement);
      }
    }
    await connection.commit();
    return Buffer.from(dump.join('\n'));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function catalogDump() {
  const db = await getMongoDb();
  const records: Record<string, unknown[]> = {};
  let size = 0;
  for (const name of collections) {
    const rows = [];
    for await (const document of db.collection(name).find({}).limit(maxRows + 1)) {
      size += BSON.calculateObjectSize(document);
      if (rows.length === maxRows || size > maxBytes * 2) throw new BackupLimitError();
      rows.push(document);
    }
    records[name] = rows;
  }
  return Buffer.from(BSON.EJSON.stringify({ exportedAt: new Date(), collections: records }, { relaxed: false }));
}

export type BackupSource = 'inventory' | 'catalog';

export async function createArchive(source: BackupSource) {
  const raw = await (source === 'inventory' ? inventoryDump() : catalogDump());
  const archive = gzipSync(raw);
  if (archive.length > maxBytes) throw new BackupLimitError();
  return archive;
}
