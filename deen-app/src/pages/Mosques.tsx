import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Page from '../components/Page';
import { arNum } from '../lib/date';
import { getLocation } from '../lib/prayerTimes';
import { directionAr, findMosques, fmtDist, mapsLink, osmLink, type Mosque } from '../lib/mosques';

type Here = { lat: number; lng: number; approx: boolean };

function locate(): Promise<Here> {
  return new Promise((res) => {
    const fallback = async () => { const l = await getLocation(); res({ lat: l.lat, lng: l.lng, approx: true }); };
    if (!navigator.geolocation) return fallback();
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, approx: false }), () => fallback(), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });
}

const dot = (color: string, size = 14) => L.divIcon({ className: '', html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 0 3px #0006"></span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

export default function Mosques() {
  const [here, setHere] = useState<Here | null>(null);
  const [list, setList] = useState<Mosque[] | null>(null);
  const [radius, setRadius] = useState(3000);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  async function load(r = radius) {
    setBusy(true); setErr('');
    try {
      const h = here ?? (await locate());
      setHere(h);
      setList(await findMosques(h.lat, h.lng, r));
    } catch { setErr(navigator.onLine ? 'تعذّر جلب المساجد الآن، حاول بعد قليل' : 'البحث عن المساجد يحتاج إنترنت'); }
    setBusy(false);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!here || !mapEl.current) return;
    if (!map.current) {
      map.current = L.map(mapEl.current, { zoomControl: true, attributionControl: true }).setView([here.lat, here.lng], 15);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
    }
    const g = layer.current!; g.clearLayers();
    L.marker([here.lat, here.lng], { icon: dot('#2563eb', 16), title: 'موقعك' }).addTo(g);
    (list ?? []).slice(0, 80).forEach((m) => {
      L.marker([m.lat, m.lng], { icon: dot(m.id === sel ? '#d97706' : '#0f766e', m.id === sel ? 20 : 14), title: m.name })
        .bindPopup(`<b>${m.name.replace(/[<>&]/g, '')}</b><br>${fmtDist(m.dist)}`)
        .on('click', () => setSel(m.id)).addTo(g);
    });
  }, [here, list, sel]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  const focus = (m: Mosque) => { setSel(m.id); map.current?.setView([m.lat, m.lng], 17); mapEl.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  return (
    <Page title="أقرب المساجد" back>
      <div ref={mapEl} className="mb-3 h-72 w-full overflow-hidden rounded-2xl bg-slate-200 dark:bg-slate-800" role="application" aria-label="خريطة المساجد" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className="input !w-auto" value={radius} onChange={(e) => { const r = Number(e.target.value); setRadius(r); load(r); }} aria-label="نطاق البحث">
          {[1000, 3000, 5000, 10000].map((r) => <option key={r} value={r}>في نطاق {fmtDist(r)}</option>)}
        </select>
        <button className="btn-ghost !min-h-10" disabled={busy} onClick={async () => { setHere(null); setBusy(true); const h = await locate(); setHere(h); setList(await findMosques(h.lat, h.lng, radius).catch(() => null)); setBusy(false); map.current?.setView([h.lat, h.lng], 15); }}>📍 تحديث موقعي</button>
        {busy && <span className="text-sm text-slate-500">جارٍ البحث…</span>}
      </div>
      {here?.approx && <p className="mb-2 text-xs text-amber-700">لم يُسمح بتحديد موقعك الحالي، فالبحث حول الموقع المحفوظ في الإعدادات.</p>}
      {err && <p className="mb-2 text-sm text-rose-600" role="alert">{err} <button className="underline" onClick={() => load()}>إعادة المحاولة</button></p>}
      {list && !list.length && !busy && <p className="text-sm text-slate-500">لا توجد مساجد مسجّلة على الخريطة في هذا النطاق. جرّب نطاقًا أوسع.</p>}
      <ul className="grid gap-2">
        {(list ?? []).map((m, i) => (
          <li key={m.id} className={`card flex items-center gap-3 !p-3 ${m.id === sel ? 'ring-2 ring-amber-500' : ''}`}>
            <button className="flex-1 text-right" onClick={() => focus(m)}>
              <p className="font-bold">{arNum(i + 1)}. {m.name}</p>
              <p className="text-xs text-slate-500">{fmtDist(m.dist)} · ناحية {directionAr(m.bearing)}</p>
            </button>
            <a className="btn-primary !min-h-10 !px-3 text-sm" href={mapsLink(m)} target="_blank" rel="noreferrer">الاتجاهات</a>
            <a className="btn-ghost !min-h-10 !px-2 text-xs" href={osmLink(m)} target="_blank" rel="noreferrer" aria-label={`${m.name} على OpenStreetMap`}>OSM</a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-400">البيانات من OpenStreetMap (مساهمات مفتوحة، قد تنقص بعض المساجد). يُرسل موقعك مقرّبًا (~١٠٠ م) لخادم Overpass للبحث فقط، ولا يُحفظ.</p>
    </Page>
  );
}
