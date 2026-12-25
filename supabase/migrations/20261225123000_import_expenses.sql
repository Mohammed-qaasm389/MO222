-- المرحلة 5: استيراد المصروفات من ملف JSON دون حذف أو تكرار.
-- إضافي فقط: لا ينشئ جداول ولا أعمدة ولا triggers ولا سياسات RLS، ولا يعدّل أي دالة قائمة.
-- expense_number يُخصَّص تلقائياً عبر trigger الجدول من expense_counters،
-- فلا يُدرج في الإدراج ولا يُعدَّل، ولا تُمسّ expense_counters مباشرة.
-- التكرار يُمنع بمطابقة (التاريخ، التصنيف، البيان، المبلغ) للمستخدم نفسه،
-- ويشمل ذلك التكرار داخل الملف نفسه لأن الصفوف تُدرج واحداً تلو الآخر.
-- كل المبالغ بالفلس (bigint): 1 د.ك = 1000 فلس.

create or replace function public.import_expenses(p_expenses jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_date date;
  v_category text;
  v_description text;
  v_amount_fils bigint;
  v_exists boolean;
  v_inserted integer := 0;
  v_skipped integer := 0;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;

  if p_expenses is null then
    return jsonb_build_object('inserted', 0, 'skipped', 0);
  end if;
  if jsonb_typeof(p_expenses) <> 'array' then
    raise exception 'قائمة المصروفات غير صالحة' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_expenses)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'صف مصروف غير صالح' using errcode = '22023';
    end if;

    if btrim(coalesce(v_item->>'expense_date', '')) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'تاريخ مصروف غير صالح' using errcode = '22023';
    end if;
    begin
      v_date := (v_item->>'expense_date')::date;
    exception when others then
      raise exception 'تاريخ مصروف غير صالح' using errcode = '22023';
    end;

    v_category := btrim(coalesce(v_item->>'category', ''));
    if v_category not in ('إيجار', 'رواتب', 'كهرباء وماء', 'صيانة', 'نقل', 'أخرى') then
      raise exception 'تصنيف مصروف غير صالح' using errcode = '22023';
    end if;

    v_description := btrim(coalesce(v_item->>'description', ''));
    if v_description = '' or char_length(v_description) > 500 then
      raise exception 'بيان مصروف غير صالح' using errcode = '22023';
    end if;

    if btrim(coalesce(v_item->>'amount_fils', '')) !~ '^[0-9]+$' then
      raise exception 'مبلغ مصروف غير صالح' using errcode = '22023';
    end if;
    v_amount_fils := (v_item->>'amount_fils')::bigint;
    if v_amount_fils <= 0 or v_amount_fils > 1000000000000 then
      raise exception 'مبلغ مصروف غير صالح' using errcode = '22023';
    end if;

    select exists (
      select 1
      from public.expenses as e
      where e.user_id = v_uid
        and e.expense_date = v_date
        and e.category = v_category
        and btrim(lower(e.description)) = btrim(lower(v_description))
        and e.amount_fils = v_amount_fils
    ) into v_exists;

    if v_exists then
      v_skipped := v_skipped + 1;
    else
      insert into public.expenses (
        user_id,
        expense_date,
        category,
        description,
        amount_fils
      ) values (
        v_uid,
        v_date,
        v_category,
        v_description,
        v_amount_fils
      );
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'skipped', v_skipped);
end;
$$;

revoke all on function public.import_expenses(jsonb) from public, anon, authenticated;
grant execute on function public.import_expenses(jsonb) to authenticated;
grant execute on function public.import_expenses(jsonb) to service_role;
