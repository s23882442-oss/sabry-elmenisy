import { getSetting } from '../db/db';

/** طريقة القراءة المفضلة: صفحات المصحف (الافتراضي) أو السورة متصلة */
export type QuranView = 'pages' | 'sura';
export const getQuranView = () => getSetting<QuranView>('quranView', 'pages');
export const readLink = (view: QuranView, sura: number, aya = 1) =>
  view === 'pages' ? `/quran/page?s=${sura}&a=${aya}` : `/quran/read?s=${sura}&a=${aya}`;
