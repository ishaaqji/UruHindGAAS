export function extractYouTubeId(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  // already an id
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.slice(1).split('/')[0] || undefined;
    }
    if (u.searchParams.get('v')) return u.searchParams.get('v') || undefined;
    const m = u.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[1];
    const m2 = u.pathname.match(/\/shorts\/([a-zA-Z0-9_-]{11})/);
    if (m2) return m2[1];
  } catch {
    // not a URL
  }
  return undefined;
}

export function youTubeEmbedUrl(url?: string): string | undefined {
  const id = extractYouTubeId(url);
  if (!id) return undefined;
  return `https://www.youtube.com/embed/${id}`;
}
