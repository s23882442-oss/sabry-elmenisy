/** روابط يوتيوب: استخراج معرّف الفيديو أو قائمة التشغيل وبناء رابط التشغيل داخل التطبيق */
export interface YtInfo { id?: string; list?: string; start: number }

const ID = /^[A-Za-z0-9_-]{11}$/;
const LIST = /^[A-Za-z0-9_-]{10,64}$/;
const HOSTS = /^((www|m|music)\.)?youtube\.com$|^youtu\.be$|^(www\.)?youtube-nocookie\.com$/;

/** «1h2m3s» أو «75» أو «75s» → ثوانٍ */
function parseT(t: string | null): number {
  if (!t) return 0;
  if (/^\d+s?$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? (Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) : 0;
}

export function youtubeInfo(raw: string): YtInfo | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !HOSTS.test(u.hostname)) return null;
  const parts = u.pathname.split('/').filter(Boolean);
  let id: string | undefined;
  if (u.hostname === 'youtu.be') id = parts[0];
  else if (parts[0] === 'watch') id = u.searchParams.get('v') ?? undefined;
  else if (['shorts', 'live', 'embed', 'v', 'e'].includes(parts[0])) id = parts[1];
  if (id && !ID.test(id)) id = undefined;
  const l = u.searchParams.get('list') ?? undefined;
  const list = l && LIST.test(l) ? l : undefined;
  if (!id && !list) return null;
  return { id, list, start: parseT(u.searchParams.get('t') ?? u.searchParams.get('start')) };
}

/** مشغّل يوتيوب بدون ملفات تعريف (youtube-nocookie) */
export function embedUrl(info: YtInfo, start = info.start, origin = location.origin): string {
  const p = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', modestbranding: '1', origin });
  if (start > 0) p.set('start', String(Math.floor(start)));
  if (info.list) p.set('list', info.list);
  return `https://www.youtube-nocookie.com/embed/${info.id ?? 'videoseries'}?${p}`;
}

/** أول رابط في نص (المشاركة من تطبيق يوتيوب ترسل الرابط داخل النص) */
export function firstUrl(...texts: (string | null | undefined)[]): string | null {
  for (const t of texts) { const m = t?.match(/https?:\/\/[^\s<>"']+/); if (m) return m[0]; }
  return null;
}

export const fmtTime = (s: number) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + `:${String(x).padStart(2, '0')}`;
};

/** عنوان الفيديو من يوتيوب (اختياري؛ إن فشل يبقى العنوان فارغًا) */
export async function youtubeTitle(url: string, ms = 5000): Promise<string> {
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: c.signal });
    clearTimeout(t);
    if (!r.ok) return '';
    const j = await r.json();
    return typeof j.title === 'string' ? j.title.slice(0, 200) : '';
  } catch { return ''; }
}
