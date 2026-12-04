import { db, getSetting, setSetting, type RefSite } from '../db/db';

export const SITE_CATEGORIES = ['حديث وتخريج', 'فتاوى وأسئلة', 'علماء ومشايخ', 'مكتبات وموسوعات', 'دعوة وتعريف بالإسلام', 'تاريخ وسيرة', 'صوتيات', 'منتديات', 'عام'] as const;

/**
 * القائمة التي أرسلها المستخدم. الروابط المكتوبة هنا تأكدنا من وجود النطاق نفسه في مراجع عامة،
 * والمواقع التي لم نتأكد من رابطها تُضاف بدون رابط ليضيفه المستخدم (مع زر بحث عن الموقع).
 */
const SEED: Omit<RefSite, 'id' | 'sortOrder'>[] = [
  { name: 'موقع الدرر السنية', url: 'https://dorar.net', category: 'حديث وتخريج' },
  { name: 'موقع نور القرآن', category: 'عام' },
  { name: 'موقع صيد الفوائد', url: 'https://saaid.net', category: 'مكتبات وموسوعات' },
  { name: 'موقع الإسلام سؤال وجواب', url: 'https://islamqa.info/ar', category: 'فتاوى وأسئلة' },
  { name: 'موقع الشيخ الألباني', url: 'https://alalbany.net', category: 'علماء ومشايخ' },
  { name: 'ملتقى أهل الحديث', url: 'https://www.ahlalhdeeth.com', category: 'منتديات' },
  { name: 'قصة الإسلام', url: 'https://islamstory.com', category: 'تاريخ وسيرة' },
  { name: 'الشبكة الإسلامية', url: 'https://www.islamweb.net', category: 'فتاوى وأسئلة' },
  { name: 'غرفة الحوار الإسلامي المسيحي', category: 'دعوة وتعريف بالإسلام' },
  { name: 'طريق الإسلام', url: 'https://ar.islamway.net', category: 'صوتيات' },
  { name: 'شبكة الطريق إلى الله', category: 'دعوة وتعريف بالإسلام' },
  { name: 'شبكة طريق الجنة', category: 'عام' },
  { name: 'مجموعة مواقع الإسلام', url: 'https://www.al-islam.com', category: 'مكتبات وموسوعات' },
  { name: 'مكتبة نداء الإيمان الصوتية', url: 'https://www.al-eman.com', category: 'صوتيات' },
  { name: 'موقع أنا السلفي – علماء الإسكندرية', url: 'https://anasalafy.com', category: 'علماء ومشايخ' },
  { name: 'موقع الشيخ ابن باز', url: 'https://binbaz.org.sa', category: 'علماء ومشايخ' },
  { name: 'موقع الشيخ ابن عثيمين', url: 'https://binothaimeen.net', category: 'علماء ومشايخ' },
  { name: 'استشارات دعوية – إسلام أون لاين', url: 'https://islamonline.net', category: 'فتاوى وأسئلة' },
  { name: 'موقع معرفة الله', url: 'https://www.knowingallah.com', category: 'دعوة وتعريف بالإسلام' },
  { name: 'البداية – التاريخ الإسلامي، موسوعة الأسرة المسلمة', category: 'تاريخ وسيرة' },
  { name: 'موقع الشبكة السلفية', category: 'عام' },
  { name: 'موقع المنهج – الموقع الرسمي للشيخ عثمان الخميس', url: 'https://almanhaj.net', category: 'علماء ومشايخ' },
  { name: 'موقع إسلام فرنسا', category: 'دعوة وتعريف بالإسلام' },
];

export async function seedSites() {
  if (!(await getSetting<boolean>('sitesSeeded', false))) await db.transaction('rw', db.sites, db.settings, async () => {
    if ((await db.sites.count()) === 0) await db.sites.bulkAdd(SEED.map((s, i) => ({ ...s, sortOrder: i, builtin: true })));
    await setSetting('sitesSeeded', true);
  });
  // إضافات لاحقة تصل للمستخدمين الحاليين مرة واحدة
  if (!(await getSetting<boolean>('sitesSeedV2', false))) {
    await db.transaction('rw', db.sites, db.settings, async () => {
      const all = await db.sites.toArray();
      if (!all.some((s) => s.url && /archive\.org/.test(s.url))) {
        const max = all.reduce((m, s) => Math.max(m, s.sortOrder), -1);
        await db.sites.add({ ...ARCHIVE_SITE, sortOrder: max + 1, builtin: true });
      }
      await setSetting('sitesSeedV2', true);
    });
  }
}

export const ARCHIVE_SITE = { name: 'أرشيف الإنترنت (Internet Archive)', url: 'https://archive.org', category: 'مكتبات وموسوعات', note: 'ملايين الكتب والمخطوطات، ونسخ محفوظة من المواقع (Wayback Machine)' };

export function normalizeUrl(raw: string): string | null {
  let v = raw.trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try { const u = new URL(v); return /\./.test(u.hostname) ? u.toString().replace(/\/$/, '') : null; } catch { return null; }
}
export const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
/** البحث داخل موقع معيّن عبر DuckDuckGo (يعمل مع أي موقع دون معرفة طريقة البحث الخاصة به) */
export const siteSearchLink = (url: string, q: string) => `https://duckduckgo.com/?q=${encodeURIComponent(`site:${domainOf(url)} ${q}`)}`;
export const findSiteLink = (name: string) => `https://duckduckgo.com/?q=${encodeURIComponent(name)}`;
