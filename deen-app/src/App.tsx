import { Route, Routes } from 'react-router-dom';
import TabBar from './components/TabBar';
import LibraryHub from './pages/LibraryHub';
import MoreHub from './pages/MoreHub';
import Settings from './pages/Settings';
import Soon from './pages/Soon';

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Soon title="الرئيسية" phase={1} />} />
        <Route path="/prayers" element={<Soon title="الصلاة" phase={1} />} />
        <Route path="/quran" element={<Soon title="القرآن" phase={2} />} />
        <Route path="/library" element={<LibraryHub />} />
        <Route path="/more" element={<MoreHub />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/tasks" element={<Soon title="مهام اليوم" phase={1} />} />
        <Route path="/notes" element={<Soon title="الملاحظات" phase={1} />} />
        <Route path="/dhikr" element={<Soon title="الأذكار" phase={3} />} />
        <Route path="/hadith" element={<Soon title="الأحاديث" phase={3} />} />
        <Route path="/journal" element={<Soon title="اليوميات" phase={3} />} />
        <Route path="/alarms" element={<Soon title="المنبّه والأذان" phase={4} />} />
        <Route path="/books" element={<Soon title="الكتب" phase={4} />} />
        <Route path="/quotes" element={<Soon title="الاقتباسات" phase={4} />} />
        <Route path="/media" element={<Soon title="فيديوهات وبودكاست" phase={5} />} />
        <Route path="/seerah" element={<Soon title="السيرة النبوية" phase={5} />} />
        <Route path="/fiqh" element={<Soon title="الفقه" phase={5} />} />
        <Route path="*" element={<Soon title="غير موجود" phase={0} />} />
      </Routes>
      <TabBar />
    </>
  );
}
