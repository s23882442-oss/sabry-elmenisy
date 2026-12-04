import Page from '../components/Page';
import MenuList from '../components/MenuList';

export default function LibraryHub() {
  return (
    <Page title="المكتبة">
      <MenuList
        items={[
          { to: '/ketab', title: 'جامع الكتب الإسلامية', hint: 'ابحث في كتب ketabonline.com واحفظ مراجعك' },
          { to: '/sites', title: 'المواقع المرجعية', hint: 'الدرر السنية، الإسلام سؤال وجواب، ابن باز وغيرها، مع البحث داخلها' },
          { to: '/books', title: 'كتبي', hint: 'أقرأ الآن · لم أبدأ بعد · قرأته — قارئ PDF بالتظليل والعلامات' },
          { to: '/archive', title: 'أرشيف الإنترنت', hint: 'ابحث في كتب archive.org واستوردها PDF إلى التطبيق' },
          { to: '/media', title: 'فيديوهات وبودكاست', hint: 'روابط تشاهدها أو تسمعها مع ملاحظاتك' },
          { to: '/quotes', title: 'الاقتباسات', hint: 'كل ما اقتبسته من الكتب والدروس في مكان واحد' },
          { to: '/notes', title: 'الملاحظات', hint: 'ملاحظات سريعة بوسوم وبحث' },
        ]}
      />
    </Page>
  );
}
