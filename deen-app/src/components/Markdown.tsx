import { Fragment, type ReactNode } from 'react';

/** عرض Markdown بسيط وآمن (بدون HTML خام): عناوين، قوائم، عريض، مائل، روابط */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<b key={k++}>{t.slice(2, -2)}</b>);
    else if (t.startsWith('*')) out.push(<i key={k++}>{t.slice(1, -1)}</i>);
    else { const [, txt, url] = /\[([^\]]+)\]\(([^)]+)\)/.exec(t)!; out.push(<a key={k++} href={url} target="_blank" rel="noreferrer" className="text-teal-700 underline dark:text-teal-400">{txt}</a>); }
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length} className="my-2 list-disc pr-6">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>); list = []; } };
  for (const l of lines) {
    const li = /^\s*[-*]\s+(.*)/.exec(l);
    if (li) { list.push(li[1]); continue; }
    flush();
    const h = /^(#{1,3})\s+(.*)/.exec(l);
    if (h) blocks.push(<p key={blocks.length} className={`mt-3 font-bold ${h[1].length === 1 ? 'text-xl' : 'text-lg'}`}>{inline(h[2])}</p>);
    else if (l.trim()) blocks.push(<p key={blocks.length} className="my-1 whitespace-pre-wrap">{inline(l)}</p>);
    else blocks.push(<Fragment key={blocks.length}><div className="h-2" /></Fragment>);
  }
  flush();
  return <div className="leading-relaxed">{blocks}</div>;
}
