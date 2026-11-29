import Page, { Empty } from '../components/Page';
export default function Soon({ title, phase }: { title: string; phase: number }) {
  return (
    <Page title={title} back>
      <Empty title="قيد البناء" hint={`هذا القسم سيكتمل في المرحلة ${phase}`} />
    </Page>
  );
}
