import { NextResponse } from 'next/server';
import { authenticate, getSessionAccount, revokeSession, sessionCookie, sessionSeconds, startSession } from '@/lib/auth-session';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;

function unavailable() {
  return NextResponse.json({ error: 'Servicio de acceso temporalmente no disponible.' }, { status: 503 });
}

export async function POST(request: Request) {
  const data: { identifier?: unknown; password?: unknown } | null = await request.json().catch(() => null);
  const identifier = typeof data?.identifier === 'string' ? data.identifier.trim() : '';
  const password = data?.password;
  if (!identifier || identifier.length > 254 || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return NextResponse.json({ error: 'Ingresa un correo o usuario y una contraseña válidos.' }, { status: 400 });
  }

  try {
    const account = await authenticate(identifier, password);
    if (!account) {
      return NextResponse.json({ error: 'Correo o contraseña incorrectos.' }, { status: 401 });
    }
    await revokeSession();
    const token = await startSession(account.id);
    const response = NextResponse.json(account, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: sessionSeconds });
    return response;
  } catch {
    return unavailable();
  }
}

export async function GET() {
  try {
    const account = await getSessionAccount();
    if (!account) return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });
    return NextResponse.json(account, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return unavailable();
  }
}

export async function DELETE() {
  try {
    await revokeSession();
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 });
    return response;
  } catch {
    return unavailable();
  }
}
