-- استعلامات تحقق قراءة فقط بعد 20261225123000_import_expenses.sql
-- قارن الأعداد والمجاميع بالخط الأساس؛ يجب ألا تتغير بمجرد تطبيق الدالة.

-- 1) الدالة والصلاحيات (لا منح لـ anon)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'import_expenses';

select
  routine_name,
  grantee::regrole as grantee,
  privilege_type
from information_schema.role_routine_grants
where routine_schema = 'public' and routine_name = 'import_expenses'
order by grantee;

-- 2) سلامة البيانات الحالية
select
  (select count(*) from public.invoices) as invoices_count,
  (select count(*) from public.invoice_items) as items_count,
  (select coalesce(sum(subtotal_fils), 0) from public.invoices) as subtotal_fils,
  (select coalesce(sum(tax_fils), 0) from public.invoices) as tax_fils,
  (select coalesce(sum(total_fils), 0) from public.invoices) as total_fils,
  (select coalesce(sum(line_total_fils), 0) from public.invoice_items) as items_total_fils,
  (select count(*) from public.expenses) as expenses_count,
  (select coalesce(sum(amount_fils), 0) from public.expenses) as expenses_total_fils;

-- 3) عدم تكرار أرقام سندات الصرف
select count(*) as duplicate_expense_numbers
from (
  select expense_number
  from public.expenses
  group by expense_number
  having count(*) > 1
) as dup;
