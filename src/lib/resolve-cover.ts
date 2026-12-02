import 'server-only';
import { parseCoverLink } from '@/lib/cover-link';

export class CoverError extends Error {}

export async function resolveCover(value: string) {
  const link = parseCoverLink(value);
  if (!link) throw new CoverError('Pega una URL HTTPS directa de imagen o un enlace de álbum de Deezer.');
  if (link.kind === 'image') return link.url;

  const unavailable = () => new CoverError('No pudimos obtener la portada del álbum. Prueba con la URL directa de la imagen.');
  try {
    const response = await fetch(`https://api.deezer.com/album/${link.albumId}`, {
      redirect: 'error', signal: AbortSignal.timeout(6000), next: { revalidate: 3600 },
    });
    if (!response.ok) throw unavailable();
    const album = await response.json();
    for (const value of [album?.cover_xl, album?.cover_big, album?.cover_medium]) {
      if (typeof value !== 'string') continue;
      const url = URL.parse(value);
      if (url?.protocol === 'https:' && !url.port && !url.username && !url.password
        && (url.hostname === 'dzcdn.net' || url.hostname.endsWith('.dzcdn.net'))) return url.href;
    }
  } catch {
    throw unavailable();
  }
  throw unavailable();
}
