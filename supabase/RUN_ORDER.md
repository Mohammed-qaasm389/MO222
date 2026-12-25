# ترتيب تنفيذ ملفات SQL (قراءة المراجعة ثم التنفيذ بنفسك)

> لم يتصل المساعد بقاعدة البيانات. نفّذ بنفسك وبالتريب، ومع كل ملف شغّل ملف التحقق المقابل له (قراءة فقط).

## 0) تشخيص قبل أي تنفيذ (قراءة فقط)
`supabase/checks/diagnose_current_db.sql`
الصق الناتج كاملاً إن ظهر أي خطأ بعد الخطوات التالية؛ يبيّن أعمدة `unit_cost_fils` و`expenses`، تعريف trigger `expense_number`، تعريفات الدوال الحالية، سياسات RLS، والصلاحيات.

## 1) التكلفة في الفواتير (سبب «الفواتير ما لها تكلفة»)
- التنفيذ: `supabase/migrations/20261225120000_unit_cost_functions.sql`
- التحقق: `supabase/checks/20261225120000_unit_cost_functions_checks.sql`
- التراجع عند الحاجة: `supabase/rollbacks/20261225120000_unit_cost_functions_rollback.sql`

بدونه تبقى دالة `save_invoice` القديمة تتجاهل `unit_cost_fils` فتُخزَّن `NULL` لكل صنف، ويتحول كل فاتورة إلى «غير محددة» في تقرير الأرباح.

## 2) اقتراح الأصناف من القاعدة
- التنفيذ: `supabase/migrations/20261225121000_suggest_items.sql`
- التحقق: `supabase/checks/20261225121000_suggest_items_checks.sql`

## 3) حفظ وحذف سندات المصروفات (سبب خطأ «ما ينضاف سند الصرف»)
- التنفيذ: `supabase/migrations/20261225122000_expense_functions.sql`
- التحقق: `supabase/checks/20261225122000_expense_functions_checks.sql`

يُفضَّل أن تسبقه خطوة التشخيص (0) للتأكد من أن trigger `expense_number` موجود وأن `expense_counters` يملك صفاً للمستخدم. الواجهة تحاول الإدراج المباشر أولاً ثم تتراجع إلى `save_expense`إن منعت RLS الإدراج المباشر.

## 4) استيراد المصروفات دون حذف أو تكرار
- التنفيذ: `supabase/migrations/20261225123000_import_expenses.sql`
- التحقق: `supabase/checks/20261225123000_import_expenses_checks.sql`

## 5) بعد التنفيذ
1. أعد بناء الواجهة `npm run build` وانشر مجلد `dist` (أو أعد تشغيل `npm run dev`).
2. أنشئ فاتورة واملأ «التكلفة (د.ك)» ثم افتح «تقرير الأرباح»: يجب أن تظهر التكلفة والربح للفاتورة.
3. أضف سند صرف: يجب أن يُحفظ ويظهر برقم سند متسلسل، ويُخصم من «صافي الربح» في التقرير.
4. صدّر JSON وافتحه: تأكد من `unit_cost_fils` و`expenses`، ثم أعد استيراده: يجب أن يتخطى الكل دون حذف أو تكرار.
