import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { autoLoadBundled } from './lib/quran';
import { startAutoUpdate } from './lib/update';
import TabBar from './components/TabBar';
import RingingOverlay from './components/RingingOverlay';
import Page, { Empty } from './components/Page';
import Home from './pages/Home';
import Prayers from './pages/Prayers';
import LibraryHub from './pages/LibraryHub';
import MoreHub from './pages/MoreHub';
import Tasks from './pages/Tasks';
import Notes from './pages/Notes';
import NoteEdit from './pages/NoteEdit';
import QuranHub from './pages/QuranHub';
import QuranReader from './pages/QuranReader';
import MushafPage from './pages/MushafPage';
import Ketab from './pages/Ketab';
import Sites from './pages/Sites';
import Archive from './pages/Archive';
import { seedSites } from './lib/sites';
import MemPlans from './pages/MemPlans';
import Review from './pages/Review';
import DhikrPage from './pages/Dhikr';
import Hadith from './pages/Hadith';
import HadithLibrary, { HadithBook } from './pages/HadithLibrary';
import Journal from './pages/Journal';
import Alarms from './pages/Alarms';
import Adhan from './pages/Adhan';
import GlobalToast from './components/GlobalToast';
import RecitationBar from './components/RecitationBar';
import NightMode from './pages/NightMode';
import Books from './pages/Books';
import Quotes from './pages/Quotes';
import Media from './pages/Media';
import MediaDetail from './pages/MediaDetail';
import Settings from './pages/Settings';
import Qibla from './pages/Qibla';
import Fasting from './pages/Fasting';
import Khatma from './pages/Khatma';
import Search from './pages/Search';
import Reports from './pages/Reports';
import { FIQH, SEERAH, TrackEntry, TrackHome } from './pages/StudyTrack';
import { getRinging, ringAdhan, startScheduler } from './lib/scheduler';
import { PRAYERS5, type Prayer5 } from './lib/prayerTimes';
import { unlockAudio } from './lib/audio';
import { carryOverTasks } from './lib/tasks';
import { ymd } from './lib/date';
import { takeShare } from './lib/shareTarget';
import { runAutoBackup } from './lib/autoBackup';
import { getSetting, setSetting } from './db/db';

const BookReader = lazy(() => import('./pages/BookReader'));
const Mosques = lazy(() => import('./pages/Mosques'));
const ShareApp = lazy(() => import('./pages/ShareApp'));
const Zakat = lazy(() => import('./pages/Zakat'));
const Kids = lazy(() => import('./pages/Kids'));
const HijriCalendar = lazy(() => import('./pages/HijriCalendar'));
const Ramadan = lazy(() => import('./pages/Ramadan'));
const Qada = lazy(() => import('./pages/Qada'));
const Recordings = lazy(() => import('./pages/Recordings'));

export default function App() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // فتح التطبيق من إشعار الأذان: يبدأ الأذان إن كان الموعد قريبًا
  useEffect(() => {
    const q = new URLSearchParams(search);
    if (q.get('ring') !== 'adhan') return;
    const p = q.get('p') as Prayer5, at = Number(q.get('at'));
    navigate(pathname, { replace: true });
    if (PRAYERS5.includes(p) && Math.abs(Date.now() - at) < 20 * 60000) ringAdhan(p, new Date(at).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }));
  }, [search, pathname, navigate]);
  useEffect(() => {
    takeShare().then((to) => { if (to) navigate(to); }).catch(() => undefined);
    getSetting<number>('installedAt', 0).then((t) => { if (!t) setSetting('installedAt', Date.now()); });
    setTimeout(() => { runAutoBackup().catch(() => undefined); }, 8000);
    startScheduler();
    carryOverTasks(ymd());
    startAutoUpdate(() => location.hash.startsWith('#/night') || !!getRinging());
    seedSites();
    autoLoadBundled(); // نص المصحف وبياناته المضمّنان يُستوردان مرة واحدة
    const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as unknown as { __bip?: Event }).__bip = e; });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <>
      <Suspense fallback={<p className="p-8 text-center">جارٍ التحميل...</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/prayers" element={<Prayers />} />
          <Route path="/quran" element={<QuranHub />} />
          <Route path="/quran/read" element={<QuranReader />} />
          <Route path="/quran/page" element={<MushafPage />} />
          <Route path="/ketab" element={<Ketab />} />
          <Route path="/sites" element={<Sites />} />
          <Route path="/archive" element={<Archive />} />
          <Route path="/adhan" element={<Adhan />} />
          <Route path="/quran/plans" element={<MemPlans />} />
          <Route path="/review" element={<Review />} />
          <Route path="/quran/khatma" element={<Khatma />} />
          <Route path="/qibla" element={<Qibla />} />
          <Route path="/mosques" element={<Mosques />} />
          <Route path="/share-app" element={<ShareApp />} />
          <Route path="/zakat" element={<Zakat />} />
          <Route path="/kids" element={<Kids />} />
          <Route path="/calendar" element={<HijriCalendar />} />
          <Route path="/ramadan" element={<Ramadan />} />
          <Route path="/qada" element={<Qada />} />
          <Route path="/quran/recordings" element={<Recordings />} />
          <Route path="/fasting" element={<Fasting />} />
          <Route path="/search" element={<Search />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/library" element={<LibraryHub />} />
          <Route path="/more" element={<MoreHub />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/notes" element={<Notes />} />
          <Route path="/notes/:id" element={<NoteEdit />} />
          <Route path="/dhikr" element={<DhikrPage />} />
          <Route path="/hadith" element={<Hadith />} />
          <Route path="/hadith/lib" element={<HadithLibrary />} />
          <Route path="/hadith/lib/:book" element={<HadithBook />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/alarms" element={<Alarms />} />
          <Route path="/night" element={<NightMode />} />
          <Route path="/books" element={<Books />} />
          <Route path="/books/:id" element={<BookReader />} />
          <Route path="/quotes" element={<Quotes />} />
          <Route path="/media" element={<Media />} />
          <Route path="/media/:id" element={<MediaDetail />} />
          <Route path="/seerah" element={<TrackHome cfg={SEERAH} />} />
          <Route path="/seerah/:id" element={<TrackEntry cfg={SEERAH} />} />
          <Route path="/fiqh" element={<TrackHome cfg={FIQH} />} />
          <Route path="/fiqh/:id" element={<TrackEntry cfg={FIQH} />} />
          <Route path="*" element={<Page title="غير موجود" back><Empty title="الصفحة غير موجودة" /></Page>} />
        </Routes>
      </Suspense>
      {pathname !== '/night' && <TabBar />}
      <RingingOverlay />
      <GlobalToast />
      <RecitationBar />
    </>
  );
}
