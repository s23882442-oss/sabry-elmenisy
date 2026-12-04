# نص المصحف وبياناته (مصدرهما: مشروع تنزيل Tanzil Project — https://tanzil.net)

تُستورد هذه الملفات تلقائيًا عند أول تشغيل للتطبيق، ولا يُعدَّل فيها أي حرف (شرط رخصة تنزيل).

| الملف | المحتوى | الرخصة | SHA-256 |
|---|---|---|---|
| quran-uthmani.txt | Tanzil Quran Text (Uthmani, Version 1.1) — نص مع أرقام الآيات، ٦٢٣٦ آية | CC BY 3.0 (نسخ حرفي فقط، ممنوع التغيير) | 6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f |
| quran-data.xml | Tanzil Quran Metadata v1.0 (السور، الأجزاء، الأحزاب، الصفحات ٦٠٤…) | CC BY (Tanzil.info) | 423afa57b81ccee79a4f15a2df1b8aa6a6c06498cfe8ce12e627adc41512c4a9 |

## كيف تم التحقق
موقع tanzil.net غير متاح من بيئة البناء، فجُمعت النسخ من مستودعات GitHub عامة مستقلة وقورنت بايتًا ببايت:
- quran-uthmani.txt: نسخة متطابقة تمامًا في ٧ مستودعات مستقلة (cyborgcode/iqra، MarcosRehtanz/adhan-companion، altaweelmustafa/Quran-API، elshoram974/mre_quran، loaighoraba/quran، mahmoud-khaled23/quran_reel_maker، syawqihacking/myquran)، وترويسة حقوق تنزيل سليمة، والنسخ الأخرى المختلفة لا تختلف إلا في خيارات التصدير من موقع تنزيل.
- quran-data.xml: ٧٥ من ٩٥ نسخة متطابقة (بعد توحيد نهايات الأسطر)، ومنها هذه النسخة بالضبط في ٢٥ مستودعًا.
- فُحص الملفان بمحللات التطبيق: ٦٢٣٦ آية، ١١٤ سورة بالترتيب، ٣٠ جزءًا، ٦٠٤ صفحات، وعدد آيات كل سورة في البيانات يطابق النص.

يُنصح بمطابقة الملف مع النسخة الرسمية من https://tanzil.net/download متى أمكن (نفس الخيارات: Uthmani، Text (with aya numbers)، مع علامات السجدة والوقف).
للتحديثات: http://tanzil.net/updates/

## حديث اليوم (`hadith-daily.json`)
- المصدر: مشروع [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api) (فرع `1`)، وهو مُتاح كملكية عامة (The Unlicense).
- المجموعتان:
  - «الأربعون النووية» (`editions/ara-nawawi.json`، ٤٢ حديثًا، sha256 `91f559b90422005b768bb449426d87d2e6fabbb43ac3a31e5c24c50ca77465e6`)
  - «الأحاديث القدسية الأربعون» (`editions/ara-qudsi.json`، ٤٠ حديثًا، sha256 `8645482e46b9ab145b3a8b740ffc7dc6902cc1cc0a1845da35b2057ec23bb55a`)
- المعالجة: حُوّل وسم `<br>` إلى سطر جديد وحُذفت المسافات الزائدة فقط. النص والتخريج كما في المصدر بلا أي تعديل آخر. رُتّبت الأحاديث بالتناوب (نووي ثم قدسي)، والمجموع ٨٢ حديثًا.
- يظهر حديث جديد كل يوم في الصفحة الرئيسية، ثم تتكرر الدورة بعد ٨٢ يومًا.
- sha256 للملف الناتج: `ca472b7018ea785e1b88e1e19aea4743c1b7102cc79102dec801f350dfc1aadd`

## التفسير (`tafsir/muyassar.json` و`tafsir/jalalayn.json`)
- المصدر: مشروع [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) (فرع `1`، ملكية عامة)، وهو منقول عن Tanzil.
  - «التفسير الميسّر» (مجمع الملك فهد): `editions/ara-kingfahadquranc.min.json`، sha256 `aa94adab346e18f7dab9e5df08058abd6a61d74554676e7c3c4eed5cfc449d59`
  - «تفسير الجلالين»: `editions/ara-jalaladdinalmah.min.json`، sha256 `088730319f32ee210dc917a3c1339593e46d5b93663cea75dc2cf74b68c4fcc9`
- المعالجة: الترتيب بالسورة ثم الآية، وحفظ النصوص فقط في مصفوفة من ٦٢٣٦ عنصرًا بترتيب المصحف، وتوحيد المسافات. لا تعديل آخر.
- الملفات الناتجة: `muyassar.json` sha256 `92037a772f7c07d40e2e2c49e37ce274091ea19fcaa4a21966347d077116f298`، و`jalalayn.json` sha256 `b953ec2c00092d7a178545a50f3ea56205931ea3e3589e98343fbd361b559630`
- لا تُحمَّل مع التطبيق. تُنزَّل أول مرة يُفتح فيها التفسير، ثم تعمل بدون إنترنت.

## ترجمة معاني القرآن بالإنجليزية (`tafsir/en-sahih.json`)
- الترجمة: **Saheeh International**، عن Tanzil.net. شروط Tanzil للترجمات: الاستخدام غير التجاري، دون تعديل، مع ذكر المصدر. التطبيق مجاني بلا إعلانات.
- المصدر: مشروع [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) (فرع `1`)، الملف `editions/eng-ummmuhammad.min.json`، sha256 `2b151ae6829e1edff538189a5ec8b102e00eaae820bbc343df53a605ec5f463f`. الاسم المذكور فيه للمترجم: «Umm Muhammad»، والمصدر tanzil.net. يُنصح بمطابقته مع ملف `en.sahih` من https://tanzil.net/trans/ متى أمكن.
- المعالجة: الترتيب بالسورة ثم الآية، ومصفوفة من ٦٢٣٦ نصًا، وتوحيد المسافات فقط.
- الملف الناتج: sha256 `6dbd5f6eecedf3a1d2f507be8cc187e2581dc1f435e6ea51fc92f51547421563`
- لا تُحمَّل مع التطبيق. تُنزَّل أول مرة تُختار فيها الترجمة.
