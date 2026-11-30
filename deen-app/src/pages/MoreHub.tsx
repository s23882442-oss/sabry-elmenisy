import Page from '../components/Page';
import MenuList from '../components/MenuList';

export default function MoreHub() {
  return (
    <Page title="المزيد">
      <MenuList
        items={[
          { to: '/tasks', title: 'مهام اليوم', hint: 'قائمة مهامك اليومية' },
          { to: '/dhikr', title: 'الأذكار والتسبيح', hint: 'مجموعات أذكارك وعدّاد التسبيح' },
          { to: '/hadith', title: 'الأحاديث', hint: 'مكتبتك الشخصية للأحاديث بمصادرها' },
          { to: '/seerah', title: 'السيرة النبوية', hint: 'دفتر دراسة السيرة حسب المراحل' },
          { to: '/fiqh', title: 'الفقه', hint: 'دفتر دراسة الفقه حسب الأبواب' },
          { to: '/journal', title: 'اليوميات', hint: 'خاطرة لكل يوم' },
          { to: '/alarms', title: 'المنبّه والأذان', hint: 'منبهات وأذان بصوت المؤذن الذي تختاره' },
          { to: '/settings', title: 'الإعدادات', hint: 'المظهر والتنبيهات والنسخ الاحتياطي' },
        ]}
      />
    </Page>
  );
}
