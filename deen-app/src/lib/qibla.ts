/** إحداثيات الكعبة المشرفة */
export const KAABA = { lat: 21.422487, lng: 39.826206 };
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** اتجاه القبلة بالدرجات من الشمال الحقيقي، باتجاه عقارب الساعة (الدائرة العظمى) */
export function qiblaBearing(lat: number, lng: number): number {
  const φ1 = rad(lat), φ2 = rad(KAABA.lat), Δλ = rad(KAABA.lng - lng);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** المسافة إلى مكة بالكيلومتر (هافرساين) */
export function distanceToKaabaKm(lat: number, lng: number): number {
  const R = 6371;
  const dφ = rad(KAABA.lat - lat), dλ = rad(KAABA.lng - lng);
  const a = Math.sin(dφ / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.sin(dλ / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const DIRS = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
export const compassName = (b: number) => DIRS[Math.round(b / 45) % 8];

/** الفرق الأقصر بين زاويتين في المدى (-180, 180] */
export function angleDiff(a: number, b: number): number {
  const d = ((a - b) % 360 + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}
