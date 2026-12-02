import { registerCustomer } from '@/lib/auth-session';

const headers = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  const name = typeof input?.nombre === 'string' ? input.nombre.trim() : '';
  const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '';
  const email = typeof input?.correo === 'string' ? input.correo.trim().toLowerCase() : '';
  const password = input?.password;

  if (name.length < 2 || name.length > 150 || /[\u0000-\u001f\u007f]/.test(name)) {
    return Response.json({ error: 'Ingresa tu nombre completo.' }, { status: 400, headers });
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return Response.json({ error: 'El usuario debe tener entre 3 y 32 caracteres. Usa letras, números, puntos, guiones o guiones bajos.' }, { status: 400, headers });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Ingresa un correo válido.' }, { status: 400, headers });
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72 || !password.trim()) {
    return Response.json({ error: 'Usa una contraseña de al menos 8 caracteres y evita que sea demasiado larga.' }, { status: 400, headers });
  }
  if (password !== input.confirmPassword) {
    return Response.json({ error: 'Las contraseñas no coinciden.' }, { status: 400, headers });
  }

  try {
    await registerCustomer({ nombre: name, username, correo: email, password });
    return Response.json({ created: true }, { status: 201, headers });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'ER_DUP_ENTRY') {
      return Response.json({ error: 'Ese usuario o correo ya está registrado. Usa otros datos o inicia sesión.' }, { status: 409, headers });
    }
    console.error('No se pudo registrar la cuenta', code ?? 'SERVICIO');
    return Response.json({ error: 'No pudimos crear tu cuenta en este momento. Vuelve a intentarlo.' }, { status: 503, headers });
  }
}
