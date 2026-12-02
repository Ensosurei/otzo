export function parseCoverLink(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password) return null;
  if (['deezer.com', 'www.deezer.com'].includes(url.hostname)) {
    const albumId = url.port ? null : /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?album\/(\d{1,18})\/?$/i.exec(url.pathname)?.[1];
    return albumId ? { kind: 'album' as const, albumId } : null;
  }
  return { kind: 'image' as const, url: url.href };
}
