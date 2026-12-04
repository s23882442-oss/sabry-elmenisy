# تسجيلات الأذان المضمّنة (CREDITS)

كل التسجيلات من ويكيميديا كومنز برخصة Creative Commons Attribution 3.0 (CC BY 3.0):
https://creativecommons.org/licenses/by/3.0/

| الملف | التسجيل | صاحب التسجيل | الرخصة |
|---|---|---|---|
| adhan-makkah.mp3 | Adhan, Great Mosque of Mecca – Jan 21, 2013 — https://commons.wikimedia.org/wiki/File:Adhan,_Great_Mosque_of_Mecca_-_Jan_21,_2013.webm | Seyfula Islam | CC BY 3.0 |
| adhan-madinah.mp3 | Call to prayer from the Prophet's Mosque — https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg | ejaz215 (Freesound) | CC BY 3.0 |
| adhan-fajr-malmo.mp3 | Eid al-Fitr Fajr azan at Malmö Mosque – 19 August 2012 — https://commons.wikimedia.org/wiki/File:Eid_al-Fitr_Fajr_azan_at_Malm%C3%B6_Mosque_-_19_August_2012.webm | Islamic Center Malmö | CC BY 3.0 |

## التعديلات
- مكة والمدينة: أُخذت من نسخة مشروع yassindaboussi/Salaty (src/assets/adhan/، مقصوصة البداية مع تلاشٍ ثانيتين وتطبيع الصوت، mono MP3).
- مالمو: أُخذت من نسخة مشروع privacyOG/SalahOS (public/audio/adhan/fajr-malmo.mp3، sha256 5de2d9ef…، مستخرجة من الفيديو ومطبّعة الصوت).
- ثم أُعيد ترميزها هنا إلى MP3 أحادي 64 kbps وحُذفت الوسوم (ffmpeg) لتصغير حجم التطبيق. لم يُغيَّر شيء آخر.

لإضافة صوت جديد: ضع الملف هنا وأضف سطرًا في voices.json بالشكل
{ "id", "name", "file", "author", "license", "source" } — واستخدم فقط تسجيلات برخصة واضحة.
