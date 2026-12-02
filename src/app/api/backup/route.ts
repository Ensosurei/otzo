import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { getSessionAccount } from '@/lib/auth-session';
import { getMongoDb } from '@/lib/mongodb';
import { getTicketSql } from '@/lib/ticket-sql';
import { BackupLimitError, BackupUnavailableError, createArchive } from '@/lib/ticket-backup';
import { adminPageSize, pageWindow } from '@/lib/pagination';

const noStore = { 'Cache-Control': 'no-store' };

function unavailable() {
  return Response.json({ error: 'El servicio de respaldos no está disponible en este momento.' }, { status: 503 });
}

function download(name: string, content: Buffer) {
  return new Response(new Uint8Array(content), {
    headers: { ...noStore, 'Content-Type': name.endsWith('.zip') ? 'application/zip' : 'application/gzip', 'Content-Disposition': `attachment; filename="${name}"` },
  });
}

function accessDenied(account: Awaited<ReturnType<typeof getSessionAccount>>, allowAuditor = false) {
  if (!account) return Response.json({ error: 'Inicia sesión.' }, { status: 401 });
  if (account.rol !== 'Administrador' && !(allowAuditor && account.rol === 'Auditor')) {
    return Response.json({ error: 'No tienes permiso para esta acción.' }, { status: 403 });
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const id = params.get('id');
    const denied = accessDenied(await getSessionAccount(), !id);
    if (denied) return denied;
    const db = getTicketSql();
    if (id) {
      if (!/^[a-f0-9-]{36}$/.test(id)) return Response.json({ error: 'Respaldo no encontrado.' }, { status: 404 });
      const [rows] = await db.execute<RowDataPacket[]>('SELECT file_name, content FROM ticket_backups WHERE id = ?', [id]);
      return rows[0] ? download(rows[0].file_name, rows[0].content) : Response.json({ error: 'Respaldo no encontrado.' }, { status: 404 });
    }
    const [history, catalog] = await Promise.allSettled([
      (async () => {
        const [count] = await db.query<RowDataPacket[]>('SELECT COUNT(*) AS total FROM ticket_backups');
        const pagination = pageWindow(Number(count[0].total), Number(params.get('pagina') ?? 1));
        const [rows] = await db.query<RowDataPacket[]>(`SELECT id, source, file_name AS fileName, size_bytes AS bytes,
          DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt FROM ticket_backups
          ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [adminPageSize, pagination.offset]);
        return { rows, pagination };
      })(),
      getMongoDb().then(database => database.command({ ping: 1 })),
    ]);
    return Response.json({
      services: { inventory: history.status === 'fulfilled', catalog: catalog.status === 'fulfilled' },
      history: history.status === 'fulfilled' ? history.value.rows : null,
      pagination: history.status === 'fulfilled' ? history.value.pagination : null,
    }, { headers: noStore });
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request) {
  try {
    const account = await getSessionAccount();
    const denied = accessDenied(account);
    if (denied || !account) return denied!;
    const payload = await request.json().catch(() => null);
    const source: unknown = payload?.source;
    if (source !== 'inventory' && source !== 'catalog' && source !== 'complete') {
      return Response.json({ error: 'Selecciona un tipo de respaldo.' }, { status: 400 });
    }
    const content = await createArchive(source);
    const id = randomUUID();
    const date = new Date().toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/, 'Z');
    const fileName = source === 'inventory' ? `otzo-inventario-${date}.sql.gz`
      : source === 'catalog' ? `otzo-catalogo-${date}.json.gz` : `otzo-completo-${date}.zip`;
    await getTicketSql().execute(
      'INSERT INTO ticket_backups (id, source, file_name, content, size_bytes, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      [id, source, fileName, content, content.length, account.id],
    );
    return Response.json({ id, fileName }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof BackupLimitError) {
      return Response.json({ error: 'El respaldo supera el límite de este centro de descargas.' }, { status: 413 });
    }
    if (error instanceof BackupUnavailableError) {
      return Response.json({ error: 'Para generar el respaldo completo, ambos servicios deben estar disponibles.' }, { status: 503 });
    }
    return unavailable();
  }
}
