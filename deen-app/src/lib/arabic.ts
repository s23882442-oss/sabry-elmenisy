/**
 * توحيد النص العربي للبحث فقط (لا يُعرض للمستخدم ولا يغيّر النص المحفوظ):
 * حذف التشكيل وعلامات المصحف والتطويل، وتوحيد الألف والياء والتاء المربوطة.
 */
export function normalizeArabic(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[آأإٱٲٳ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** مقتطف حول أول تطابق */
export function snippet(text: string, q: string, around = 50): string {
  const nt = normalizeArabic(text), nq = normalizeArabic(q);
  const flat = text.replace(/\s+/g, ' ');
  if (!nq) return flat.slice(0, around * 2);
  const i = nt.indexOf(nq);
  if (i < 0) return flat.slice(0, around * 2);
  // المواضع في النص الموحّد تقريبية بالنسبة للأصل بسبب حذف التشكيل، لذا نقيس بالنسبة
  const ratio = flat.length / Math.max(1, nt.length);
  const start = Math.max(0, Math.floor(i * ratio) - around);
  return (start > 0 ? '…' : '') + flat.slice(start, start + around * 2 + q.length) + (start + around * 2 + q.length < flat.length ? '…' : '');
}

/**
 * مفتاح «الرسم» للبحث في المصحف العثماني: الرسم العثماني يكتب ألفات بالألف الخنجرية أو يحذفها
 * (ٱلْعَـٰلَمِينَ، ٱلصَّلَوٰةَ، هَـٰذَا) بخلاف الإملاء المعتاد، فنحذف كل الألفات والمسافات من الطرفين
 * حتى يطابق «الحمد لله رب العالمين» و«الصلاة» و«هذا» ما يكتبه المستخدم. للبحث فقط.
 */
export function rasmKey(s: string): string {
  return normalizeArabic(s.replace(/ۧ/g, 'ي').replace(/وٰ/g, 'ا')).replace(/[اء\s]/g, '');
}
