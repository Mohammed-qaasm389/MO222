-- تشخيص قراءة فقط: شغّل هذا الملف في SQL Editor والصق الناتج كاملاً
-- لمعرفة سبب عدم حفظ التكلفة وسبب خطأ إضافة سند الصرف بدقة.

-- 1) أعمدة الجداول المعنية (الأنواع والقيم الافتراضية)
select
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('invoices', 'invoice_items', 'expenses', 'expense_counters')
order by table_name, ordinal_position;

-- 2) triggers على expenses (هل expense_number يُسنَد قبل الإدراج أم بعده؟)
select
  t.tgname as trigger_name,
  t.tgtype,
  t.tgenabled,
  pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'expenses'
  and not t.tgisinternal
order by t.tgname;

-- 3) تعريفات الدوال الحالية (هذا يبيّن هل ما زالت save_invoice القديمة هي المفعّلة)
select
  n.nspname as schema,
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  pg_get_function_result(p.oid) as returns,
  p.prosecdef as security_definer,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.proname in (
    'prepare_lines', 'prepare_lines_with_cost',
    'save_invoice', 'import_backup', 'delete_invoice',
    'save_expense', 'delete_expense', 'suggest_items', 'import_expenses'
  )
order by n.nspname, p.proname, args;

-- 4) سياسات RLS على expenses و invoice_items
select
  schemaname,
  tablename,
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('expenses', 'invoice_items', 'invoices')
order by tablename, policyname;

-- 5) صلاحيات الجداول لـ authenticated
select
  table_name,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('expenses', 'invoice_items', 'invoices', 'expense_counters')
  and grantee = 'authenticated'
order by table_name, privilege_type;

-- 6) حالة البيانات الحالية للأصناف والتكلفة
select
  (select count(*) from public.invoices) as invoices_count,
  (select count(*) from public.invoice_items) as items_count,
  (select count(*) from public.invoice_items where unit_cost_fils is null) as null_cost_items,
  (select count(*) from public.invoice_items where unit_cost_fils is not null) as defined_cost_items,
  (select count(*) from public.expenses) as expenses_count,
  (select coalesce(sum(amount_fils), 0) from public.expenses) as expenses_total_fils;
