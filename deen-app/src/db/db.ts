import Dexie, { type Table } from 'dexie';

export type PrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'qiyam' | 'duha';
export type PrayerStatus = 'ontime' | 'late' | 'missed' | 'none';

export interface PrayerLog { date: string; prayer: PrayerName; status: PrayerStatus; note?: string; updatedAt: number }
export interface PrayerTimesCache { month: string; lat: number; lng: number; method: number; source: 'aladhan' | 'local'; days: DayTimes[]; fetchedAt: number }
export interface DayTimes { date: string; hijri?: string; fajr: string; sunrise: string; dhuhr: string; asr: string; maghrib: string; isha: string }

export interface ReadingLog { id?: number; date: string; fromAyah: number; toAyah: number; pages: number }
export interface MemorizationPlan { id?: number; surah: number; startAyah: number; endAyah: number; days: number; createdAt: number }
export interface MemorizationItem { id?: number; planId: number; portion: number; fromAyah: number; toAyah: number; dueDate: string; ease: number; interval: number; repetitions: number; lastRating?: Rating }
export type Rating = 'hard' | 'good' | 'easy';

export interface Dhikr { id?: number; text: string; target: number; set: string; source?: string; sortOrder: number }
export interface DhikrLog { id?: number; date: string; dhikrId: number; count: number }

export interface Hadith { id?: number; text: string; source: string; grading: 'sahih' | 'hasan' | 'daif' | 'other'; gradedBy?: string; tags: string[]; memorize: boolean; createdAt: number; srs?: SrsState }
export interface SrsState { dueDate: string; ease: number; interval: number; repetitions: number; lastRating?: Rating }

export interface SeerahEntry { id?: number; era: string; title: string; body: string; sourceRef?: string; createdAt: number }
export interface FiqhNote { id?: number; topic: string; title: string; body: string; madhhab?: string; sourceRef?: string; createdAt: number }

export type BookStatus = 'unread' | 'reading' | 'done';
export type BookSource = 'file' | 'archive' | 'ketab' | 'link';
/** كتاب PDF محفوظ داخل التطبيق (blob)، أو كتاب على الإنترنت نتابع قراءته (kind = 'online') */
export interface Book {
  id?: number; title: string; blob?: Blob; cover?: string; totalPages: number; lastPage: number; addedAt: number;
  kind?: 'pdf' | 'online'; author?: string; status?: BookStatus; startedAt?: string; finishedAt?: string; lastOpenedAt?: number;
  source?: BookSource; sourceUrl?: string; ketabId?: number; ketabPart?: number;
}
export interface Bookmark { id?: number; bookId: number; page: number; label?: string }
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';
/** rects: مستطيلات التظليل نسبةً لأبعاد الصفحة (0..1) حتى تبقى صحيحة مع أي تكبير */
export interface Highlight { id?: number; bookId: number; page: number; text: string; createdAt: number; color?: HighlightColor; note?: string; rects?: [number, number, number, number][] }

export type QuoteSource = 'book' | 'media' | 'seerah' | 'fiqh' | 'note' | 'other';
export interface Quote { id?: number; sourceType: QuoteSource; sourceId?: number; sourceLabel: string; locator?: string; text: string; note?: string; tags: string[]; createdAt: number }

export type RepeatRule = { kind: 'once'; date: string } | { kind: 'daily' } | { kind: 'weekdays'; days: number[] };
export interface Alarm { id?: number; label: string; time: string; repeatRule: RepeatRule; enabled: boolean; sound: string; volume: number; snoozeMinutes: number; lastFired?: string; snoozeUntil?: number }

export interface Note { id?: number; title: string; body: string; tags: string[]; pinned: boolean; updatedAt: number }
export interface JournalEntry { date: string; body: string; mood?: string; updatedAt: number }
export interface Task { id?: number; title: string; date: string; done: boolean; carriedFrom?: string; sortOrder: number }

export interface MediaItem { id?: number; url: string; title: string; type: 'video' | 'podcast'; series?: string; status: 'todo' | 'listening' | 'done'; note?: string; addedAt: number; /** موضع المشاهدة بالثواني (يوتيوب داخل التطبيق) */ pos?: number }

export type PrayerToggle = Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>;
export interface AdhanSettings { perPrayer: PrayerToggle; muezzinVoice: string; /** صوت خاص بالفجر (فيه «الصلاة خير من النوم»)، فارغ = نفس صوت المؤذن */ fajrVoice?: string; volume: number }

export interface Setting { key: string; value: unknown }

/** ملفات يرفعها المستخدم: نص المصحف، بيانات السور، أصوات الأذان والمنبه */
export type FileKind = 'quran-text' | 'quran-meta' | 'adhan' | 'alarm-sound' | 'recitation';
export interface UserFile { id?: number; kind: FileKind; name: string; blob: Blob; license?: string; sourceUrl?: string; sha256?: string; addedAt: number }
export interface DevRequest { id?: number; text: string; done: boolean; createdAt: number }
export type FastKind = 'ramadan' | 'qada' | 'nafl' | 'other';
export interface FastDay { date: string; kind: FastKind; note?: string }
export interface Khatma { id?: number; startDate: string; days: number; position: number; createdAt: number; finishedAt?: string }
/** موقع مرجعي إسلامي في المكتبة (رابط فقط، لا يُنسخ محتواه) */
export interface RefSite { id?: number; name: string; url?: string; category: string; note?: string; sortOrder: number; builtin?: boolean }
/** كتب الحديث المنزّلة (مكتبة الحديث) */
export interface LibHadith { book: string; n: number; sec: number; t: string; g?: { name: string; grade: string }[] }
export interface QuranAyah { idx: number; sura: number; aya: number; text: string }

export class DeenDB extends Dexie {
  prayerLogs!: Table<PrayerLog, [string, PrayerName]>;
  prayerTimes!: Table<PrayerTimesCache, string>;
  readingLogs!: Table<ReadingLog, number>;
  memPlans!: Table<MemorizationPlan, number>;
  memItems!: Table<MemorizationItem, number>;
  dhikr!: Table<Dhikr, number>;
  dhikrLogs!: Table<DhikrLog, number>;
  hadith!: Table<Hadith, number>;
  seerah!: Table<SeerahEntry, number>;
  fiqh!: Table<FiqhNote, number>;
  books!: Table<Book, number>;
  bookmarks!: Table<Bookmark, number>;
  highlights!: Table<Highlight, number>;
  quotes!: Table<Quote, number>;
  alarms!: Table<Alarm, number>;
  notes!: Table<Note, number>;
  journal!: Table<JournalEntry, string>;
  tasks!: Table<Task, number>;
  media!: Table<MediaItem, number>;
  settings!: Table<Setting, string>;
  files!: Table<UserFile, number>;
  devRequests!: Table<DevRequest, number>;
  quran!: Table<QuranAyah, number>;
  hadithLib!: Table<LibHadith, [string, number]>;
  fasts!: Table<FastDay, string>;
  khatmas!: Table<Khatma, number>;
  sites!: Table<RefSite, number>;

  constructor() {
    super('my-daily-deen');
    this.version(1).stores({
      prayerLogs: '[date+prayer], date',
      prayerTimes: 'month',
      readingLogs: '++id, date',
      memPlans: '++id',
      memItems: '++id, planId, dueDate',
      dhikr: '++id, set, sortOrder',
      dhikrLogs: '++id, [date+dhikrId], date',
      hadith: '++id, source, grading, *tags, createdAt',
      seerah: '++id, era, createdAt',
      fiqh: '++id, topic, createdAt',
      books: '++id, addedAt',
      bookmarks: '++id, bookId',
      highlights: '++id, bookId',
      quotes: '++id, sourceType, *tags, createdAt',
      alarms: '++id',
      notes: '++id, pinned, updatedAt, *tags',
      journal: 'date',
      tasks: '++id, date, [date+sortOrder]',
      media: '++id, type, status, series, addedAt',
      settings: 'key',
    });
    this.version(2).stores({
      files: '++id, kind',
      devRequests: '++id, createdAt',
      quran: 'idx, [sura+aya], sura',
    });
    this.version(3).stores({
      fasts: 'date, kind',
      khatmas: '++id, createdAt',
    });
    this.version(4).stores({
      sites: '++id, category, sortOrder',
    });
    this.version(5).stores({
      hadithLib: '[book+n], book, [book+sec]',
    });
  }
}

export const db = new DeenDB();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value });
}
