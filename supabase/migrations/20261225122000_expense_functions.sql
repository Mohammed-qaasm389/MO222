-- المرحلة 3: دوال حفظ وحذف سندات المصروفات.
-- إضافي فقط: لا ينشئ جداول ولا أعمدة ولا triggers ولا سياسات RLS، ولا يعدّل أي دالة قائمة.
-- expense_number يُخصَّص تلقائياً عبر trigger الجدول من expense_counters،
-- لذلك لا تُدرج الدالة expense_number في عملية الإدراج ولا تعدّله عند التعديل.
-- كل المبالغ بالفلس (bigint): 1 د.ك = 1000 فلس.

create or replace function public.save_expense(
  p_expense_id bigint,
  p_expense_date date,
  p_category text,
  p_description text,
  p_amount_fils bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_category text := btrim(coalesce(p_category, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_expense_id bigint;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;
  if p_expense_date is null then
    raise exception 'تاريخ المصروف مطلوب' using errcode = '22023';
  end if;
  if v_category not in ('إيجار', 'رواتب', 'كهرباء وماء', 'صيانة', 'نقل', 'أخرى') then
    raise exception 'تصنيف المصروف غير صالح' using errcode = '22023';
  end if;
  if v_description = '' then
    raise exception 'بيان المصروف مطلوب' using errcode = '22023';
  end if;
  if char_length(v_description) > 500 then
    raise exception 'بيان المصروف طويل جداً' using errcode = '22023';
  end if;
  if p_amount_fils is null or p_amount_fils <= 0 or p_amount_fils > 1000000000000 then
    raise exception 'المبلغ يجب أن يكون أكبر من صفر' using errcode = '22023';
  end if;

  if p_expense_id is null then
    insert into public.expenses (
      user_id,
      expense_date,
      category,
      description,
      amount_fils
    ) values (
      v_uid,
      p_expense_date,
      v_category,
      v_description,
      p_amount_fils
    )
    returning id into v_expense_id;
  else
    update public.expenses
    set
      expense_date = p_expense_date,
      category = v_category,
      description = v_description,
      amount_fils = p_amount_fils
    where id = p_expense_id
      and user_id = v_uid
    returning id into v_expense_id;

    if v_expense_id is null then
      raise exception 'سند المصروف غير موجود' using errcode = 'P0002';
    end if;
  end if;

  select jsonb_build_object(
    'id', expense.id,
    'expense_number', expense.expense_number,
    'expense_date', expense.expense_date,
    'category', expense.category,
    'description', expense.description,
    'amount_fils', expense.amount_fils,
    'created_at', expense.created_at
  )
  into v_result
  from public.expenses as expense
  where expense.id = v_expense_id
    and expense.user_id = v_uid;

  return v_result;
end;
$$;

create or replace function public.delete_expense(p_expense_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted bigint;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;

  delete from public.expenses
  where id = p_expense_id
    and user_id = v_uid
  returning id into v_deleted;

  if v_deleted is null then
    raise exception 'سند المصروف غير موجود' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_expense(bigint, date, text, text, bigint) from public, anon, authenticated;
revoke all on function public.delete_expense(bigint) from public, anon, authenticated;

grant execute on function public.save_expense(bigint, date, text, text, bigint) to authenticated;
grant execute on function public.delete_expense(bigint) to authenticated;

grant execute on function public.save_expense(bigint, date, text, text, bigint) to service_role;
grant execute on function public.delete_expense(bigint) to service_role;
