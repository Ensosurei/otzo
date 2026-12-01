'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { fetchTiDB } from '@/lib/tidb-client';
import { TicketLogo } from '@/components/ticketotzo/TicketHeader';

interface LoginUser { id: number; username: string; correo: string; rol?: string; estado?: string; [key: string]: unknown }

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const identifier = email.trim();
      const users = await fetchTiDB<LoginUser[]>('/usuarios');
      const user = Array.isArray(users) ? users.find((item) =>
        item.username?.toLowerCase() === identifier.toLowerCase() || item.correo?.toLowerCase() === identifier.toLowerCase()
      ) : undefined;
      if (!user || user.estado === 'Inactivo') {
        setError(user ? 'Tu cuenta está inactiva. Contacta a soporte.' : 'Correo o contraseña incorrectos.');
        return;
      }
      const result = await fetchTiDB<LoginUser[]>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: user.username, password }),
      });
      if (!Array.isArray(result) || result.length === 0) {
        setError('Correo o contraseña incorrectos.');
        return;
      }
      const account = result[0];
      localStorage.setItem('usuario_otzo', JSON.stringify(account));
      router.push(account.rol === 'Administrador' || account.rol === 'Auditor' ? '/admin/monitoreo' : '/inicio');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos conectar con el servicio. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <TicketLogo />
        <h1 className="auth-heading" id="login-title">¡Qué gusto verte!</h1>
        <p className="auth-caption">Inicia sesión para encontrar tus eventos favoritos y tener tus boletos a la mano.</p>
        {error && <div className="auth-notice" role="alert"><AlertCircle size={15} className="inline mr-2" />{error}</div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span className="ticket-label"><Mail size={14} className="inline mr-1.5" />Correo electrónico</span>
            <input className="ticket-input" type="text" autoComplete="username" required placeholder="Correo o nombre de usuario" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span className="ticket-label"><LockKeyhole size={14} className="inline mr-1.5" />Contraseña</span>
            <span className="relative block">
              <input className="ticket-input pr-12" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required placeholder="Ingresa tu contraseña" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
          </label>
          <div className="flex justify-end -mt-2"><a className="auth-link" href="/recuperar">¿Olvidaste tu contraseña?</a></div>
          <button className="ticket-button w-full" type="submit" disabled={loading}>{loading ? 'Iniciando sesión…' : <>Iniciar sesión <ArrowRight size={16} /></>}</button>
        </form>
        <p className="mt-6 text-center text-xs text-slate-500">¿Aún no tienes cuenta? <a className="auth-link" href="/registro">Crear cuenta</a></p>
        <p className="mt-3 text-center text-xs"><a className="auth-link" href="/acceso">¿Qué vamos a hacer hoy?</a></p>
      </section>
    </main>
  );
}
