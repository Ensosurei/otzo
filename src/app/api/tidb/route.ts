import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSessionAccount } from '@/lib/auth-session';

function md5(str: string): string {
  return crypto.createHash('md5').update(str).digest('hex');
}

function parseWwwAuthenticate(header: string): Record<string, string> {
  const params: Record<string, string> = {};
  const regex = /(\w+)=["']?([^"',]+)["']?/g;
  let match;
  while ((match = regex.exec(header)) !== null) {
    params[match[1]] = match[2];
  }
  return params;
}

function generateDigestAuthHeader(
  method: string,
  uri: string,
  wwwAuthHeader: string,
  publicKey: string,
  privateKey: string
): string {
  const params = parseWwwAuthenticate(wwwAuthHeader);
  const realm = params.realm || '';
  const nonce = params.nonce || '';
  const qop = params.qop || '';
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');

  // HA1 = MD5(username:realm:password)
  const ha1 = md5(`${publicKey}:${realm}:${privateKey}`);

  // HA2 = MD5(method:digestURI)
  const ha2 = md5(`${method}:${uri}`);

  let response: string;
  if (qop) {
    // response = MD5(HA1:nonce:nc:cnonce:qop:HA2)
    response = md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);
  } else {
    // response = MD5(HA1:nonce:HA2)
    response = md5(`${ha1}:${nonce}:${ha2}`);
  }

  let authHeader = `Digest username="${publicKey}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"`;
  if (qop) {
    authHeader += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
  }

  return authHeader;
}

export async function POST(req: NextRequest) {
  try {
    const { endpoint, method = 'GET', body } = await req.json();
    if (typeof endpoint !== 'string' || !['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
      return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
    }

    const users = endpoint === '/usuarios' && (method === 'GET' || method === 'POST')
      || /^\/usuarios\/[0-9]+$/.test(endpoint) && ['GET', 'PUT', 'DELETE'].includes(method);
    const products = endpoint === '/productos' && (method === 'GET' || method === 'POST')
      || /^\/productos\/[0-9]+$/.test(endpoint) && ['GET', 'PUT', 'DELETE'].includes(method);
    const backupLog = endpoint === '/respaldos/log' && (method === 'GET' || method === 'POST');
    const inventory = /^\/inventario\?event_id=[A-Za-z0-9_%.-]+$/.test(endpoint) && method === 'GET';
    if (!users && !products && !backupLog && !inventory) {
      return NextResponse.json({ error: 'Ruta no disponible.' }, { status: 404 });
    }
    if (!inventory) {
      const account = await getSessionAccount();
      if (!account) return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
      const { rol } = account;
      const privileged = rol === 'Administrador' || rol === 'Auditor';
      const allowed = products
        ? rol === 'Capturista' || (method === 'GET' && privileged)
        : rol === 'Administrador' || (method === 'GET' && rol === 'Auditor');
      if (!allowed) return NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 });
    }

    const rawUrl = process.env.TIDB_DATA_APP_URL || '';
    const publicKey = (process.env.TIDB_PUBLIC_KEY || '').trim();
    const privateKey = (process.env.TIDB_PRIVATE_KEY || '').trim();

    if (!publicKey || !privateKey || !rawUrl) {
      return NextResponse.json(
        { error: 'Faltan credenciales en .env.local (TIDB_DATA_APP_URL, TIDB_PUBLIC_KEY o TIDB_PRIVATE_KEY)' },
        { status: 500 }
      );
    }

    const baseUrl = rawUrl.replace(/\/$/, '');
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const fullUrl = `${baseUrl}${cleanEndpoint}`;

    const parsedUrl = new URL(fullUrl);
    const uriPath = parsedUrl.pathname + parsedUrl.search;

    const requestOptions: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (body && method !== 'GET') {
      requestOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    // Paso 1: Petición inicial para obtener el reto 401
    let response = await fetch(fullUrl, requestOptions);

    if (response.status === 401) {
      const wwwAuth = response.headers.get('www-authenticate');
      if (wwwAuth) {
        const authHeader = generateDigestAuthHeader(
          method,
          uriPath,
          wwwAuth,
          publicKey,
          privateKey
        );

        // Paso 2: Reintentar con el encabezado Authorization
        response = await fetch(fullUrl, {
          ...requestOptions,
          headers: {
            ...requestOptions.headers,
            Authorization: authHeader,
          },
        });
      }
    }

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `Error TiDB [${response.status}]: ${errorText || response.statusText}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data.data?.rows || data);
  } catch {
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
