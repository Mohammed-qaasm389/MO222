-- تراجع عن 20261225120000_unit_cost_functions.sql
-- يُعيد تعريف save_invoice و import_backup إلى حالتهما السابقة دون المساس بأي بيانات
-- (عمود unit_cost_fils والقيم المخزّنة فيه تبقى كما هي، ولا يُحذف أي جدول أو عمود).

create or replace function public.save_invoice(
  p_invoice_id bigint,
  p_invoice_date date,
  p_customer_name text,
  p_customer_phone text,
  p_tax_percent numeric,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := btrim(coalesce(p_customer_phone, ''));
  v_tax numeric;
  v_tax_milli bigint;
  v_number bigint;
  v_invoice_id bigint;
  v_subtotal bigint := 0;
  v_tax_fils bigint;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'اسم العميل مطلوب' using errcode = '22023';
  end if;
  if char_length(v_name) > 200 then
    raise exception 'اسم العميل طويل جداً' using errcode = '22023';
  end if;
  if v_phone = '' then
    raise exception 'رقم العميل مطلوب' using errcode = '22023';
  end if;
  if char_length(v_phone) > 30 then
    raise exception 'رقم العميل طويل جداً' using errcode = '22023';
  end if;
  if p_invoice_date is null then
    raise exception 'تاريخ الفاتورة مطلوب' using errcode = '22023';
  end if;
  if p_tax_percent is null or p_tax_percent < 0 or p_tax_percent > 100 or p_tax_percent <> trunc(p_tax_percent, 3) then
    raise exception 'نسبة الضريبة يجب أن تكون بين 0 و 100' using errcode = '22023';
  end if;

  v_tax := trunc(p_tax_percent, 3);
  v_tax_milli := trunc(v_tax * 1000)::bigint;

  if p_invoice_id is null then
    insert into public.invoice_counters as counters (user_id, next_number)
    values (v_uid, 1)
    on conflict (user_id) do update
      set next_number = counters.next_number
    returning next_number into v_number;

    insert into public.invoices (
      user_id,
      invoice_number,
      invoice_date,
      customer_name,
      customer_phone,
      tax_percent,
      subtotal_fils,
      tax_fils,
      total_fils
    ) values (
      v_uid,
      v_number,
      p_invoice_date,
      v_name,
      v_phone,
      v_tax,
      0,
      0,
      0
    )
    returning id into v_invoice_id;
  else
    update public.invoices
    set
      invoice_date = p_invoice_date,
      customer_name = v_name,
      customer_phone = v_phone,
      tax_percent = v_tax
    where id = p_invoice_id
      and user_id = v_uid
    returning id into v_invoice_id;

    if v_invoice_id is null then
      raise exception 'الفاتورة غير موجودة' using errcode = 'P0002';
    end if;

    delete from public.invoice_items
    where invoice_id = v_invoice_id
      and user_id = v_uid;
  end if;

  insert into public.invoice_items (
    invoice_id,
    user_id,
    line_no,
    description,
    quantity,
    unit_price_fils,
    line_total_fils
  )
  select
    v_invoice_id,
    v_uid,
    lines.line_no,
    lines.description,
    lines.quantity,
    lines.unit_price_fils,
    lines.line_total_fils
  from private.prepare_lines(p_items) as lines;

  select coalesce(sum(line_total_fils), 0)
  into v_subtotal
  from public.invoice_items
  where invoice_id = v_invoice_id
    and user_id = v_uid;

  v_tax_fils := trunc(((v_subtotal::numeric * v_tax_milli) + 50000) / 100000)::bigint;

  update public.invoices
  set
    subtotal_fils = v_subtotal,
    tax_fils = v_tax_fils,
    total_fils = v_subtotal + v_tax_fils
  where id = v_invoice_id
    and user_id = v_uid;

  if p_invoice_id is null then
    update public.invoice_counters
    set next_number = v_number + 1
    where user_id = v_uid
      and next_number = v_number;
    if not found then
      raise exception 'تعذر تخصيص رقم الفاتورة' using errcode = '40001';
    end if;
  end if;

  select jsonb_build_object(
    'id', invoice.id,
    'invoice_number', invoice.invoice_number,
    'invoice_number_text', invoice.invoice_number_text,
    'invoice_date', invoice.invoice_date,
    'customer_name', invoice.customer_name,
    'customer_phone', invoice.customer_phone,
    'tax_percent', invoice.tax_percent,
    'subtotal_fils', invoice.subtotal_fils,
    'tax_fils', invoice.tax_fils,
    'total_fils', invoice.total_fils,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', item.id,
          'line_no', item.line_no,
          'description', item.description,
          'quantity', item.quantity,
          'unit_price_fils', item.unit_price_fils,
          'line_total_fils', item.line_total_fils
        )
        order by item.line_no
      )
      from public.invoice_items as item
      where item.invoice_id = invoice.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.invoices as invoice
  where invoice.id = v_invoice_id
    and invoice.user_id = v_uid;

  return v_result;
end;
$$;

create or replace function public.import_backup(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_settings jsonb;
  v_invoice jsonb;
  v_number bigint;
  v_name text;
  v_phone text;
  v_tax numeric;
  v_tax_milli bigint;
  v_date date;
  v_invoice_id bigint;
  v_subtotal bigint;
  v_tax_fils bigint;
  v_inserted integer := 0;
  v_skipped integer := 0;
  v_seen bigint[] := array[]::bigint[];
  v_max bigint;
  v_requested bigint := 1;
  v_target bigint;
  v_shop_name text;
  v_shop_phone text;
  v_default_tax numeric;
  v_logo_path text;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'ملف النسخة الاحتياطية تالف' using errcode = '22023';
  end if;

  insert into public.invoice_counters as counters (user_id, next_number)
  values (v_uid, 1)
  on conflict (user_id) do update
    set next_number = counters.next_number;

  v_settings := p_payload->'settings';
  if v_settings is not null and jsonb_typeof(v_settings) = 'object' then
    v_shop_name := btrim(coalesce(v_settings->>'shop_name', ''));
    v_shop_phone := btrim(coalesce(v_settings->>'shop_phone', ''));
    if char_length(v_shop_name) > 200 or char_length(v_shop_phone) > 30 then
      raise exception 'بيانات المتجر في الملف غير صالحة' using errcode = '22023';
    end if;
    begin
      v_default_tax := coalesce((v_settings->>'default_tax_percent')::numeric, 0);
    exception
      when others then
        raise exception 'نسبة الضريبة في الملف غير صالحة' using errcode = '22023';
    end;
    if v_default_tax < 0 or v_default_tax > 100 or v_default_tax <> trunc(v_default_tax, 3) then
      raise exception 'نسبة الضريبة يجب أن تكون بين 0 و 100' using errcode = '22023';
    end if;

    v_logo_path := nullif(btrim(coalesce(v_settings->>'logo_path', '')), '');
    if v_logo_path is not null and v_logo_path <> v_uid::text || '/logo.jpg' then
      raise exception 'مسار الشعار غير صالح' using errcode = '22023';
    end if;

    insert into public.shop_settings (
      user_id,
      shop_name,
      shop_phone,
      default_tax_percent,
      logo_path
    ) values (
      v_uid,
      v_shop_name,
      v_shop_phone,
      v_default_tax,
      case when jsonb_exists(v_settings, 'logo_path') then v_logo_path else null end
    )
    on conflict (user_id) do update
    set
      shop_name = excluded.shop_name,
      shop_phone = excluded.shop_phone,
      default_tax_percent = excluded.default_tax_percent,
      logo_path = case
        when jsonb_exists(v_settings, 'logo_path') then excluded.logo_path
        else public.shop_settings.logo_path
      end;
  end if;

  if jsonb_exists(p_payload, 'invoices') and jsonb_typeof(p_payload->'invoices') <> 'array' then
    raise exception 'ملف النسخة الاحتياطية تالف' using errcode = '22023';
  end if;

  for v_invoice in
    select value from jsonb_array_elements(coalesce(p_payload->'invoices', '[]'::jsonb))
  loop
    begin
      v_number := (v_invoice->>'invoice_number')::bigint;
    exception
      when others then
        raise exception 'رقم فاتورة في الملف غير صالح' using errcode = '22023';
    end;
    if v_number is null or v_number < 1 then
      raise exception 'رقم فاتورة في الملف غير صالح' using errcode = '22023';
    end if;

    if v_number = any (v_seen) or exists (
      select 1
      from public.invoices
      where user_id = v_uid
        and invoice_number = v_number
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    v_seen := array_append(v_seen, v_number);

    v_name := btrim(coalesce(v_invoice->>'customer_name', ''));
    v_phone := btrim(coalesce(v_invoice->>'customer_phone', ''));
    if v_name = '' or char_length(v_name) > 200 then
      raise exception 'اسم العميل في الملف مطلوب' using errcode = '22023';
    end if;
    if v_phone = '' or char_length(v_phone) > 30 then
      raise exception 'رقم العميل في الملف مطلوب' using errcode = '22023';
    end if;

    begin
      v_date := (v_invoice->>'invoice_date')::date;
      v_tax := (v_invoice->>'tax_percent')::numeric;
    exception
      when others then
        raise exception 'بيانات فاتورة في الملف غير صالحة' using errcode = '22023';
    end;
    if v_date is null or v_tax is null or v_tax < 0 or v_tax > 100 or v_tax <> trunc(v_tax, 3) then
      raise exception 'بيانات فاتورة في الملف غير صالحة' using errcode = '22023';
    end if;
    v_tax_milli := trunc(v_tax * 1000)::bigint;

    insert into public.invoices (
      user_id,
      invoice_number,
      invoice_date,
      customer_name,
      customer_phone,
      tax_percent,
      subtotal_fils,
      tax_fils,
      total_fils
    ) values (
      v_uid,
      v_number,
      v_date,
      v_name,
      v_phone,
      trunc(v_tax, 3),
      0,
      0,
      0
    )
    returning id into v_invoice_id;

    insert into public.invoice_items (
      invoice_id,
      user_id,
      line_no,
      description,
      quantity,
      unit_price_fils,
      line_total_fils
    )
    select
      v_invoice_id,
      v_uid,
      lines.line_no,
      lines.description,
      lines.quantity,
      lines.unit_price_fils,
      lines.line_total_fils
    from private.prepare_lines(coalesce(v_invoice->'items', '[]'::jsonb)) as lines;

    select coalesce(sum(line_total_fils), 0)
    into v_subtotal
    from public.invoice_items
    where invoice_id = v_invoice_id;

    v_tax_fils := trunc(((v_subtotal::numeric * v_tax_milli) + 50000) / 100000)::bigint;

    update public.invoices
    set
      subtotal_fils = v_subtotal,
      tax_fils = v_tax_fils,
      total_fils = v_subtotal + v_tax_fils
    where id = v_invoice_id;

    v_inserted := v_inserted + 1;
  end loop;

  select coalesce(max(invoice_number), 0)
  into v_max
  from public.invoices
  where user_id = v_uid;

  if jsonb_exists(p_payload, 'next_number') and nullif(p_payload->>'next_number', '') is not null then
    begin
      v_requested := (p_payload->>'next_number')::bigint;
    exception
      when others then
        raise exception 'عداد الفواتير في الملف غير صالح' using errcode = '22023';
    end;
    if v_requested < 1 then
      raise exception 'عداد الفواتير في الملف غير صالح' using errcode = '22023';
    end if;
  else
    v_requested := 1;
  end if;

  v_target := greatest(v_requested, v_max + 1);

  update public.invoice_counters
  set next_number = greatest(next_number, v_target)
  where user_id = v_uid
  returning next_number into v_target;

  return jsonb_build_object(
    'inserted', v_inserted,
    'skipped', v_skipped,
    'next_number', v_target
  );
end;
$$;

drop function if exists private.prepare_lines_with_cost(jsonb);

revoke all on function public.save_invoice(bigint, date, text, text, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.import_backup(jsonb) from public, anon, authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to authenticated;
grant execute on function public.import_backup(jsonb) to authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to service_role;
grant execute on function public.import_backup(jsonb) to service_role;
