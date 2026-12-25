-- استعلامات تحقق قراءة فقط بعد 20261225121000_suggest_items.sql

-- 1) وجود الدالة بالتوقيع والصلاحيات الصحيحة
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  pg_get_function_result(p.oid) as returns,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'suggest_items';

select grantee::regrole as grantee, privilege_type
from information_schema.role_routine_grants
where routine_schema = 'public' and routine_name = 'suggest_items';

-- 2) لا توجد صلاحيات لـ anon (يجب أن تكون النتيجة فارغة)
select grantee::regrole as grantee, privilege_type
from information_schema.role_routine_grants
where routine_schema = 'public' and routine_name = 'suggest_items'
  and grantee = 'anon';

-- 3) الأعداد والمجاميع لم تتغير
select
  (select count(*) from public.invoices) as invoices_count,
  (select count(*) from public.invoice_items) as items_count,
  (select coalesce(sum(subtotal_fils), 0) from public.invoices) as subtotal_fils,
  (select coalesce(sum(tax_fils), 0) from public.invoices) as tax_fils,
  (select coalesce(sum(total_fils), 0) from public.invoices) as total_fils,
  (select coalesce(sum(line_total_fils), 0) from public.invoice_items) as items_total_fils;
