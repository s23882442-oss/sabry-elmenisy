/**
 * التحديث التلقائي للتطبيق المثبّت على الموبايل:
 * التطبيق المثبّت قد يبقى مفتوحًا في الخلفية أيامًا فلا يبحث المتصفح عن نسخة جديدة،
 * لذا نبحث عند كل فتح وعند كل عودة للتطبيق، وعند وصول نسخة جديدة نعيد التحميل مرة واحدة
 * (إلا أثناء الوضع الليلي أو رنين منبّه حتى لا ينقطع المنبّه؛ يُطبّق التحديث في الفتح التالي).
 */
export function startAutoUpdate(isBusy: () => boolean) {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const hadController = !!sw.controller;
  let last = 0;
  const check = async () => {
    if (Date.now() - last < 60_000) return;
    last = Date.now();
    try { await (await sw.getRegistration())?.update(); } catch { /* بدون إنترنت */ }
  };
  let reloaded = false;
  const apply = () => { if (!reloaded && !isBusy()) { reloaded = true; location.reload(); } };
  sw.addEventListener('controllerchange', () => {
    if (!hadController) return; // أول تثبيت وليس تحديثًا
    if (!isBusy()) apply();
    else document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') apply(); });
  });
  check();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('online', check);
}
