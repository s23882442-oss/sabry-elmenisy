export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}
export async function shareText(t: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) { try { await navigator.share({ text: t }); return 'shared'; } catch { /* أُلغيت المشاركة */ } }
  return (await copyText(t)) ? 'copied' : 'failed';
}
export function download(name: string, content: BlobPart, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
