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
