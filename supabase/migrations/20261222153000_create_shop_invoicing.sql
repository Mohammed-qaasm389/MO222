-- فواتير متجر واحد.
-- الأرقام تُخصص داخل الدالة عند الحفظ، والعداد لا ينقص عند الحذف.
-- المبالغ بالفلس (1 د.ك = 1000 فلس). الضريبة تُقرب لأقرب فلس.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.prepare_lines(p_items jsonb)
returns table (
  line_no integer,
  description text,
  quantity numeric,
  unit_price_fils bigint,
  line_total_fils bigint
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_desc text;
  v_qty numeric;
  v_price bigint;
  v_line bigint;
  v_line_no integer := 0;
  v_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'أضف بنداً واحداً على الأقل' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 then
    raise exception 'أضف بنداً واحداً على الأقل' using errcode = '22023';
  end if;
  if v_count > 100 then
    raise exception 'عدد البنود أكبر من الحد المسموح' using errcode = '22023';
  end if;

  for v_item in
    select value from jsonb_array_elements(p_items)
  loop
    v_line_no := v_line_no + 1;
    v_desc := btrim(coalesce(v_item->>'description', ''));
    if v_desc = '' then
      raise exception 'وصف البند مطلوب' using errcode = '22023';
    end if;
    if char_length(v_desc) > 500 then
      raise exception 'وصف البند طويل جداً' using errcode = '22023';
    end if;

    begin
      v_qty := (v_item->>'quantity')::numeric;
    exception
      when others then
        raise exception 'الكمية غير صالحة' using errcode = '22023';
    end;

    if v_qty is null or v_qty <= 0 then
      raise exception 'الكمية يجب أن تكون أكبر من صفر' using errcode = '22023';
    end if;
    if v_qty > 1000000 or v_qty <> trunc(v_qty, 3) then
      raise exception 'الكمية غير صالحة' using errcode = '22023';
    end if;

    begin
      v_price := (v_item->>'unit_price_fils')::bigint;
    exception
      when others then
        raise exception 'سعر الوحدة غير صالح' using errcode = '22023';
    end;

    if v_price is null or v_price < 0 or v_price > 1000000000000 then
      raise exception 'سعر الوحدة لا يمكن أن يكون سالباً' using errcode = '22023';
    end if;

    v_line := trunc((((v_qty * 1000) * v_price) + 500) / 1000)::bigint;
    if v_line < 0 then
      raise exception 'إجمالي البند غير صالح' using errcode = '22023';
    end if;

    line_no := v_line_no;
    description := v_desc;
    quantity := v_qty;
    unit_price_fils := v_price;
    line_total_fils := v_line;
    return next;
  end loop;
end;
$$;

revoke all on function private.prepare_lines(jsonb) from public, anon, authenticated;

create table public.shop_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  shop_name text not null default '',
  shop_phone text not null default '',
  default_tax_percent numeric(6,3) not null default 0,
  logo_path text,
  updated_at timestamptz not null default now(),
  constraint shop_settings_tax_check check (default_tax_percent >= 0 and default_tax_percent <= 100),
  constraint shop_settings_name_len check (char_length(shop_name) <= 200),
  constraint shop_settings_phone_len check (char_length(shop_phone) <= 30)
);

create table public.invoice_counters (
  user_id uuid primary key references auth.users (id) on delete cascade,
  next_number bigint not null default 1,
  constraint invoice_counters_next_check check (next_number >= 1)
);

create table public.invoices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_number bigint not null,
  invoice_number_text text generated always as (lpad(invoice_number::text, 4, '0')) stored,
  invoice_date date not null,
  customer_name text not null,
  customer_phone text not null,
  tax_percent numeric(6,3) not null,
  subtotal_fils bigint not null,
  tax_fils bigint not null,
  total_fils bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_number_check check (invoice_number > 0),
  constraint invoices_customer_name_check check (char_length(btrim(customer_name)) between 1 and 200),
  constraint invoices_customer_phone_check check (char_length(btrim(customer_phone)) between 1 and 30),
  constraint invoices_tax_check check (tax_percent >= 0 and tax_percent <= 100),
  constraint invoices_money_check check (
    subtotal_fils >= 0
    and tax_fils >= 0
    and total_fils = subtotal_fils + tax_fils
  ),
  constraint invoices_user_number_key unique (user_id, invoice_number)
);

create table public.invoice_items (
  id bigint generated always as identity primary key,
  invoice_id bigint not null references public.invoices (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  line_no integer not null,
  description text not null,
  quantity numeric(12,3) not null,
  unit_price_fils bigint not null,
  line_total_fils bigint not null,
  constraint invoice_items_line_check check (line_no > 0),
  constraint invoice_items_description_check check (char_length(btrim(description)) between 1 and 500),
  constraint invoice_items_quantity_check check (quantity > 0 and quantity <= 1000000),
  constraint invoice_items_price_check check (unit_price_fils >= 0),
  constraint invoice_items_total_check check (line_total_fils >= 0),
  constraint invoice_items_invoice_line_key unique (invoice_id, line_no)
);

create index invoices_user_created_idx
  on public.invoices (user_id, created_at desc, id desc);

create index invoices_user_phone_idx
  on public.invoices (user_id, customer_phone);

create index invoices_user_number_text_idx
  on public.invoices (user_id, invoice_number_text);

create index invoice_items_invoice_id_idx
  on public.invoice_items (invoice_id);

create index invoice_items_user_id_idx
  on public.invoice_items (user_id);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

create trigger shop_settings_set_updated_at
before update on public.shop_settings
for each row execute function private.set_updated_at();

create trigger invoices_set_updated_at
before update on public.invoices
for each row execute function private.set_updated_at();

alter table public.shop_settings enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;

create policy shop_settings_select
on public.shop_settings
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy shop_settings_insert
on public.shop_settings
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy shop_settings_update
on public.shop_settings
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy invoice_counters_select
on public.invoice_counters
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy invoices_select
on public.invoices
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy invoice_items_select
on public.invoice_items
for select
to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.shop_settings from public, anon, authenticated;
revoke all on table public.invoice_counters from public, anon, authenticated;
revoke all on table public.invoices from public, anon, authenticated;
revoke all on table public.invoice_items from public, anon, authenticated;

grant select, insert, update on public.shop_settings to authenticated;
grant select on public.invoice_counters to authenticated;
grant select on public.invoices to authenticated;
grant select on public.invoice_items to authenticated;

grant select, insert, update, delete on public.shop_settings to service_role;
grant select, insert, update, delete on public.invoice_counters to service_role;
grant select, insert, update, delete on public.invoices to service_role;
grant select, insert, update, delete on public.invoice_items to service_role;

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

create or replace function public.delete_invoice(p_invoice_id bigint)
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

  delete from public.invoices
  where id = p_invoice_id
    and user_id = v_uid
  returning id into v_deleted;

  if v_deleted is null then
    raise exception 'الفاتورة غير موجودة' using errcode = 'P0002';
  end if;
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

revoke all on function public.save_invoice(bigint, date, text, text, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.delete_invoice(bigint) from public, anon, authenticated;
revoke all on function public.import_backup(jsonb) from public, anon, authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to authenticated;
grant execute on function public.delete_invoice(bigint) to authenticated;
grant execute on function public.import_backup(jsonb) to authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to service_role;
grant execute on function public.delete_invoice(bigint) to service_role;
grant execute on function public.import_backup(jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types, type)
values (
  'logos',
  'logos',
  false,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp'],
  'STANDARD'
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists logos_select_own on storage.objects;
drop policy if exists logos_insert_own on storage.objects;
drop policy if exists logos_update_own on storage.objects;
drop policy if exists logos_delete_own on storage.objects;

create policy logos_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy logos_insert_own
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy logos_update_own
on storage.objects
for update
to authenticated
using (
  bucket_id = 'logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy logos_delete_own
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'logos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
