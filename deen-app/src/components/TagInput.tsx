export function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,،#]/).map((x) => x.trim()).filter(Boolean))];
}
export default function TagInput({ value, onChange, id = 'tags' }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <div>
      <label className="label" htmlFor={id}>الوسوم (افصل بينها بفاصلة)</label>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder="مثال: صلاة، رمضان" />
    </div>
  );
}
