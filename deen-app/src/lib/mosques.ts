/** أقرب المساجد من بيانات OpenStreetMap (عبر Overpass API المجاني) */
export interface Mosque { id: string; name: string; lat: number; lng: number; dist: number; bearing: number }

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
const DIRS = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
export const directionAr = (deg: number) => DIRS[Math.round(deg / 45) % 8];
export const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} م` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} كم`);

interface OsmEl { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }

/** يبحث عن المساجد حول نقطة (الموقع يُقرَّب لـ ~١٠٠ متر قبل الإرسال) */
export async function findMosques(lat: number, lng: number, radius = 3000, signal?: AbortSignal): Promise<Mosque[]> {
  const la = Math.round(lat * 1000) / 1000, lo = Math.round(lng * 1000) / 1000;
  const q = `[out:json][timeout:25];nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radius},${la},${lo});out center 120;`;
  let lastErr: unknown;
  for (const ep of ENDPOINTS) {
    try {
      const r = await fetch(ep, { method: 'POST', body: new URLSearchParams({ data: q }), signal });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { elements: OsmEl[] };
      const me = { lat, lng };
      return j.elements
        .map((e) => {
          const p = e.center ? { lat: e.center.lat, lng: e.center.lon } : { lat: e.lat!, lng: e.lon! };
          if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
          const t = e.tags ?? {};
          const name = t['name:ar'] || t.name || t['name:en'] || 'مسجد (بدون اسم على الخريطة)';
          return { id: `${e.type}/${e.id}`, name, ...p, dist: distanceM(me, p), bearing: bearingDeg(me, p) };
        })
        .filter((x): x is Mosque => !!x)
        .sort((a, b) => a.dist - b.dist);
    } catch (e) { if (signal?.aborted) throw e; lastErr = e; }
  }
  throw lastErr ?? new Error('overpass');
}

export const mapsLink = (m: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}&travelmode=walking`;
export const osmLink = (m: Mosque) => `https://www.openstreetmap.org/${m.id}`;
