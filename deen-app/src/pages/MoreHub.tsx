import Page from '../components/Page';
import MenuList from '../components/MenuList';

export default function MoreHub() {
  return (
    <Page title="المزيد">
      <MenuList
        items={[
          { to: '/search', title: 'البحث الشامل', hint: 'ابحث في القرآن وكل ما كتبته وحفظته' },
          { to: '/sites', title: 'المواقع المرجعية', hint: 'مواقع إسلامية موثوقة والبحث فيها' },
          { to: '/archive', title: 'أرشيف الإنترنت', hint: 'ابحث في كتب archive.org واستورد PDF' },
          { to: '/ketab', title: 'جامع الكتب الإسلامية', hint: 'مرجع: ابحث في كتب ketabonline.com' },
          { to: '/reports', title: 'التقارير', hint: 'إحصائيات أسبوعية وشهرية لعباداتك ومهامك' },
          { to: '/qibla', title: 'اتجاه القبلة', hint: 'بوصلة تعمل بدون إنترنت' },
          { to: '/mosques', title: 'أقرب المساجد', hint: 'خريطة بالمساجد حولك مع المسافة والاتجاهات' },
          { to: '/fasting', title: 'متابعة الصيام', hint: 'رمضان والقضاء والتطوّع' },
          { to: '/quran/khatma', title: 'ختمة القرآن', hint: 'خطة ختمة بعدد أيام تحدده' },
          { to: '/tasks', title: 'مهام اليوم', hint: 'قائمة مهامك اليومية' },
          { to: '/dhikr', title: 'الأذكار والتسبيح', hint: 'مجموعات أذكارك وعدّاد التسبيح' },
          { to: '/hadith/lib', title: 'مكتبة الحديث', hint: 'البخاري ومسلم والسنن والموطأ: تصفّح وابحث بدون إنترنت' },
          { to: '/hadith', title: 'الأحاديث', hint: 'مكتبتك الشخصية للأحاديث بمصادرها' },
          { to: '/seerah', title: 'السيرة النبوية', hint: 'دفتر دراسة السيرة حسب المراحل' },
          { to: '/fiqh', title: 'الفقه', hint: 'دفتر دراسة الفقه حسب الأبواب' },
          { to: '/journal', title: 'اليوميات', hint: 'خاطرة لكل يوم' },
          { to: '/adhan', title: 'الأذان والتذكير بذكر الله', hint: 'إعداد الأذان، والأذان والتطبيق مغلق، ورسائل التذكير' },
          { to: '/alarms', title: 'المنبّه', hint: 'منبهات للفجر والقيام وغيرها' },
          { to: '/settings', title: 'الإعدادات', hint: 'المظهر والتنبيهات والنسخ الاحتياطي' },
        ]}
      />
    </Page>
  );
}
