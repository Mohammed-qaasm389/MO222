-- المرحلة 2: اقتراح الأصناف المباعة سابقاً من قاعدة البيانات (بدون جدول منتجات).
-- دالة قراءة فقط تعتمد RLS الحالي على invoices/invoice_items، فلا ترى إلا أصناف المستخدم المسجّل.
-- بحث جزئي، بدون تكرار (distinct on الوصف)، وأحدث استخدام حسب تاريخ الفاتورة ثم الأحدث.
-- لا تُنشئ جداول ولا أعمدة ولا تعدّل أي دالة قائمة.

create or replace function public.suggest_items(
  p_query text,
  p_limit integer default 20
)
returns table (
  description text,
  unit_price_fils bigint,
  unit_cost_fils bigint
)
language sql
security invoker
stable
set search_path = ''
as $$
  with pattern as (
    select
      '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as value
    where btrim(coalesce(p_query, '')) <> ''
  )
  select distinct on (btrim(lower(item.description)))
    item.description,
    item.unit_price_fils,
    item.unit_cost_fils
  from pattern
  join public.invoice_items as item
    on item.description ilike pattern.value escape '\'
  join public.invoices as invoice
    on invoice.id = item.invoice_id
   and invoice.user_id = item.user_id
  order by
    btrim(lower(item.description)),
    invoice.invoice_date desc,
    invoice.created_at desc,
    invoice.id desc,
    item.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

revoke all on function public.suggest_items(text, integer) from public, anon, authenticated;
grant execute on function public.suggest_items(text, integer) to authenticated;
