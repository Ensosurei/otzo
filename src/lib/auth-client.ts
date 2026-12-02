export async function endSession() {
  const response = await fetch('/api/auth', { method: 'DELETE' });
  if (!response.ok) throw new Error('No pudimos cerrar la sesión. Intenta de nuevo.');
  localStorage.removeItem('usuario_otzo');
}
