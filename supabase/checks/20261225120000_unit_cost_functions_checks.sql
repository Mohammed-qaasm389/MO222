-- استعلامات تحقق قراءة فقط بعد تطبيق 20261225120000_unit_cost_functions.sql
-- قارن النتائج بالخط الأساس المسجّل قبل التطبيق؛ يجب أن تتطابق الأعداد والمجاميع تماماً.

-- 1) عدد الفواتير ومجاميعها (يجب ألا تتغير)
select
  count(*) as invoices_count,
  coalesce(sum(subtotal_fils), 0) as subtotal_fils,
  coalesce(sum(tax_fils), 0) as tax_fils,
  coalesce(sum(total_fils), 0) as total_fils,
  coalesce(max(invoice_number), 0) as max_invoice_number
from public.invoices;

-- 2) عدد الأصناف ومجموعها ومزامنتها مع فواتيرها (يجب ألا تتغير)
select
  count(*) as items_count,
  coalesce(sum(line_total_fils), 0) as items_total_fils,
  count(*) filter (where unit_cost_fils is null) as undefined_cost_items,
  count(*) filter (where unit_cost_fils is not null) as defined_cost_items,
  coalesce(sum(unit_cost_fils), 0) as sum_unit_cost_fils
from public.invoice_items;

-- 3) التحقق من سلامة التكلفة والقيود
select
  count(*) filter (where unit_cost_fils < 0) as negative_cost_items,
  count(*) filter (where unit_cost_fils > 1000000000000) as out_of_range_cost_items
from public.invoice_items;

-- 4) الدوال المطلوبة موجودة بالتوقيع الصحيح
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.proname in ('prepare_lines', 'prepare_lines_with_cost', 'save_invoice', 'import_backup', 'delete_invoice')
order by n.nspname, p.proname;

-- 5) الصلاحيات: لا يوجد منح لـ anon، ومنح تنفيذ لـ authenticated فقط على الدوال العامة
select
  n.nspname as schema,
  p.proname,
  g.grantee::regrole as grantee,
  g.privilege_type
from information_schema.role_routine_grants g
join pg_proc p on p.proname = g.routine_name
join pg_namespace n on n.oid = p.pronamespace and n.nspname = g.routine_schema
where n.nspname in ('public', 'private')
  and p.proname in ('prepare_lines', 'prepare_lines_with_cost', 'save_invoice', 'import_backup', 'delete_invoice')
order by n.nspname, p.proname, g.grantee;
