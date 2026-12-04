/**
 * حاسبة زكاة المال — حساب رقمي فقط.
 * المرجع: دار الإفتاء المصرية، فتوى «نصاب زكاة المال بالعملة المصرية»
 * https://www.dar-alifta.org/ar/fatwa/details/16827
 * النصاب: قيمة ٨٥ جرامًا من الذهب عيار ٢١، والواجب ربع العشر (٢٫٥٪)
 * إذا حال الحول الهجري وكان المال فائضًا عن الحاجات الأصلية وخاليًا من الدين.
 */
export const NISAB_GRAMS = 85;
export const NISAB_KARAT = 21;
export const RATE = 0.025;
export const SOURCE = { name: 'دار الإفتاء المصرية — نصاب زكاة المال', url: 'https://www.dar-alifta.org/ar/fatwa/details/16827' };

export interface ZakatInput {
  gold21Price: number; // سعر جرام الذهب عيار ٢١
  cash: number; // نقود وحسابات ومدخرات
  goldSavingsGrams21: number; // ذهب مدّخر (بالجرام، محوّل لعيار ٢١)
  investments: number; // أسهم وشهادات وعروض تجارة (بالقيمة)
  debts: number; // ديون حالّة عليك
}
export interface ZakatResult { nisab: number; total: number; reached: boolean; zakat: number }

export function computeZakat(i: ZakatInput): ZakatResult {
  const n = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
  const nisab = n(i.gold21Price) * NISAB_GRAMS;
  const total = Math.max(0, n(i.cash) + n(i.goldSavingsGrams21) * n(i.gold21Price) + n(i.investments) - n(i.debts));
  const reached = nisab > 0 && total >= nisab;
  return { nisab, total, reached, zakat: reached ? total * RATE : 0 };
}

/** تحويل جرامات من عيار لآخر حسب نسبة الذهب الخالص (حساب رياضي) */
export const toKarat21 = (grams: number, karat: number) => (grams * karat) / 21;
