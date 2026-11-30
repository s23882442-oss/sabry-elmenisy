import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export { pdfjs };

export async function openPdf(blob: Blob) {
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
}

/** غلاف مصغّر من الصفحة الأولى */
export async function makeCover(doc: Awaited<ReturnType<typeof openPdf>>): Promise<string> {
  const page = await doc.getPage(1);
  const v = page.getViewport({ scale: 1 });
  const scale = 240 / v.width;
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
  return c.toDataURL('image/jpeg', 0.7);
}
