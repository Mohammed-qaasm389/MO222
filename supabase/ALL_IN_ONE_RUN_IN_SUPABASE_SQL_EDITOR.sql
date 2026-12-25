-- Ø§Ù„Ù…Ø±Ø­Ù„Ø© 1: Ø¯Ø¹Ù… Ø³Ø¹Ø± Ø§Ù„ØªÙƒÙ„ÙØ© Ù„Ù„ÙˆØ­Ø¯Ø© (unit_cost_fils) ÙÙŠ Ø¯ÙˆØ§Ù„ Ø§Ù„ÙÙˆØ§ØªÙŠØ± ÙˆØ§Ù„Ø§Ø³ØªÙŠØ±Ø§Ø¯.
-- Ø¥Ø¶Ø§ÙÙŠ ÙÙ‚Ø·: Ù„Ø§ ÙŠÙ†Ø´Ø¦ Ø£Ø¹Ù…Ø¯Ø© Ø£Ùˆ Ø¬Ø¯Ø§ÙˆÙ„ Ø£Ùˆ triggers Ø£Ùˆ Ø³ÙŠØ§Ø³Ø§Øª RLSØŒ ÙˆÙ„Ø§ ÙŠØ­Ø°Ù Ø£ÙŠ Ø¯Ø§Ù„Ø© Ù‚Ø§Ø¦Ù…Ø©.
-- ÙƒÙ„ Ø§Ù„Ù…Ø¨Ø§Ù„Øº Ø¨Ø§Ù„ÙÙ„Ø³ (bigint): 1 Ø¯.Ùƒ = 1000 ÙÙ„Ø³.
-- unit_cost_fils Ø§Ø®ØªÙŠØ§Ø±ÙŠØ› NULL ÙŠØ¹Ù†ÙŠ Â«ØªÙƒÙ„ÙØ© ØºÙŠØ± Ù…Ø­Ø¯Ø¯Ø©Â»ØŒ ÙˆØ§Ù„Ø£ØµÙ†Ø§Ù Ø§Ù„Ù‚Ø¯ÙŠÙ…Ø© ØªØ¨Ù‚Ù‰ NULL.

-- 1) Ø¯Ø§Ù„Ø© Ø¬Ø¯ÙŠØ¯Ø© Ø¨Ø§Ø³Ù… Ø¬Ø¯ÙŠØ¯ Ù„Ø£Ù† Ù†ÙˆØ¹ Ø§Ù„Ø¥Ø±Ø¬Ø§Ø¹ Ø§Ø®ØªÙ„Ù (Ù„Ø§ Ù†Ø­Ø°Ù private.prepare_lines Ø§Ù„Ù‚Ø¯ÙŠÙ…Ø©).
create or replace function private.prepare_lines_with_cost(p_items jsonb)
returns table (
  line_no integer,
  description text,
  quantity numeric,
  unit_price_fils bigint,
  unit_cost_fils bigint,
  has_cost_key boolean,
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
  v_cost bigint;
  v_has_cost boolean;
  v_line bigint;
  v_line_no integer := 0;
  v_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Ø£Ø¶Ù Ø¨Ù†Ø¯Ø§Ù‹ ÙˆØ§Ø­Ø¯Ø§Ù‹ Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 then
    raise exception 'Ø£Ø¶Ù Ø¨Ù†Ø¯Ø§Ù‹ ÙˆØ§Ø­Ø¯Ø§Ù‹ Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„' using errcode = '22023';
  end if;
  if v_count > 100 then
    raise exception 'Ø¹Ø¯Ø¯ Ø§Ù„Ø¨Ù†ÙˆØ¯ Ø£ÙƒØ¨Ø± Ù…Ù† Ø§Ù„Ø­Ø¯ Ø§Ù„Ù…Ø³Ù…ÙˆØ­' using errcode = '22023';
  end if;

  for v_item in
    select value from jsonb_array_elements(p_items)
  loop
    v_line_no := v_line_no + 1;
    v_desc := btrim(coalesce(v_item->>'description', ''));
    if v_desc = '' then
      raise exception 'ÙˆØµÙ Ø§Ù„Ø¨Ù†Ø¯ Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
    end if;
    if char_length(v_desc) > 500 then
      raise exception 'ÙˆØµÙ Ø§Ù„Ø¨Ù†Ø¯ Ø·ÙˆÙŠÙ„ Ø¬Ø¯Ø§Ù‹' using errcode = '22023';
    end if;

    begin
      v_qty := (v_item->>'quantity')::numeric;
    exception
      when others then
        raise exception 'Ø§Ù„ÙƒÙ…ÙŠØ© ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
    end;

    if v_qty is null or v_qty <= 0 then
      raise exception 'Ø§Ù„ÙƒÙ…ÙŠØ© ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† Ø£ÙƒØ¨Ø± Ù…Ù† ØµÙØ±' using errcode = '22023';
    end if;
    if v_qty > 1000000 or v_qty <> trunc(v_qty, 3) then
      raise exception 'Ø§Ù„ÙƒÙ…ÙŠØ© ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
    end if;

    begin
      v_price := (v_item->>'unit_price_fils')::bigint;
    exception
      when others then
        raise exception 'Ø³Ø¹Ø± Ø§Ù„ÙˆØ­Ø¯Ø© ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end;

    if v_price is null or v_price < 0 or v_price > 1000000000000 then
      raise exception 'Ø³Ø¹Ø± Ø§Ù„ÙˆØ­Ø¯Ø© Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø£Ù† ÙŠÙƒÙˆÙ† Ø³Ø§Ù„Ø¨Ø§Ù‹' using errcode = '22023';
    end if;

    -- Ø§Ù„ØªÙƒÙ„ÙØ© Ø§Ø®ØªÙŠØ§Ø±ÙŠØ©: ØºÙŠØ§Ø¨ Ø§Ù„Ù…ÙØªØ§Ø­ Ø£Ùˆ Ù‚ÙŠÙ…ØªÙ‡ NULL ØªØ¹Ù†ÙŠ Â«ØºÙŠØ± Ù…Ø­Ø¯Ø¯Ø©Â».
    v_has_cost := jsonb_typeof(v_item) = 'object' and jsonb_exists(v_item, 'unit_cost_fils');
    v_cost := null;
    if v_has_cost and nullif(btrim(coalesce(v_item->>'unit_cost_fils', '')), '') is not null then
      begin
        v_cost := (v_item->>'unit_cost_fils')::bigint;
      exception
        when others then
          raise exception 'Ø³Ø¹Ø± Ø§Ù„ØªÙƒÙ„ÙØ© ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
      end;
      if v_cost < 0 or v_cost > 1000000000000 then
        raise exception 'Ø³Ø¹Ø± Ø§Ù„ØªÙƒÙ„ÙØ© ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
      end if;
    end if;

    v_line := trunc((((v_qty * 1000) * v_price) + 500) / 1000)::bigint;
    if v_line < 0 then
      raise exception 'Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„Ø¨Ù†Ø¯ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;

    line_no := v_line_no;
    description := v_desc;
    quantity := v_qty;
    unit_price_fils := v_price;
    unit_cost_fils := v_cost;
    has_cost_key := v_has_cost;
    line_total_fils := v_line;
    return next;
  end loop;
end;
$$;

revoke all on function private.prepare_lines_with_cost(jsonb) from public, anon, authenticated;

-- 2) ØªØ­Ø¯ÙŠØ« save_invoice Ø¨Ù†ÙØ³ Ø§Ù„ØªÙˆÙ‚ÙŠØ¹ ÙˆØ§Ù„Ø­ÙØ¸ Ø¹Ù„Ù‰ ÙƒÙ„ Ø§Ù„ØªØ­Ù‚Ù‚Ø§Øª ÙˆØ§Ù„ØµÙ„Ø§Ø­ÙŠØ§Øª.
-- Ø¹Ù†Ø¯ Ø§Ù„ØªØ¹Ø¯ÙŠÙ„ ØªÙØ­ÙØ¸ ØªÙƒÙ„ÙØ© Ø§Ù„Ø£ØµÙ†Ø§Ù Ø§Ù„Ø­Ø§Ù„ÙŠØ© Ø¥Ù† Ù„Ù… ØªÙØ±Ø³Ù„ ØªÙƒÙ„ÙØ© Ø¬Ø¯ÙŠØ¯Ø© ÙÙŠ Ø§Ù„Ø¨Ù†Ø¯ØŒ
-- Ø¨Ù…Ø·Ø§Ø¨Ù‚Ø© Ø§Ù„ÙˆØµÙ ÙÙ‚Ø·Ø› ÙˆØ¹Ù†Ø¯ ØºÙŠØ§Ø¨ Ø§Ù„ØªØ·Ø§Ø¨Ù‚ Ø£Ùˆ ØªÙƒØ±Ø§Ø± Ø§Ù„ÙˆØµÙ Ø¨ØªÙƒØ§Ù„ÙŠÙ Ù…Ø®ØªÙ„ÙØ© ØªÙØ®Ø²ÙŽÙ‘Ù† NULL.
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
  v_old_items jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
  end if;
  if char_length(v_name) > 200 then
    raise exception 'Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø·ÙˆÙŠÙ„ Ø¬Ø¯Ø§Ù‹' using errcode = '22023';
  end if;
  if v_phone = '' then
    raise exception 'Ø±Ù‚Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
  end if;
  if char_length(v_phone) > 30 then
    raise exception 'Ø±Ù‚Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø·ÙˆÙŠÙ„ Ø¬Ø¯Ø§Ù‹' using errcode = '22023';
  end if;
  if p_invoice_date is null then
    raise exception 'ØªØ§Ø±ÙŠØ® Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
  end if;
  if p_tax_percent is null or p_tax_percent < 0 or p_tax_percent > 100 or p_tax_percent <> trunc(p_tax_percent, 3) then
    raise exception 'Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† Ø¨ÙŠÙ† 0 Ùˆ 100' using errcode = '22023';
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
      raise exception 'Ø§Ù„ÙØ§ØªÙˆØ±Ø© ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯Ø©' using errcode = 'P0002';
    end if;

    -- Ø§Ù„ØªÙ‚Ø· Ø§Ù„ØªÙƒÙ„ÙØ© Ø§Ù„Ø­Ø§Ù„ÙŠØ© Ù‚Ø¨Ù„ Ø­Ø°Ù Ø§Ù„Ø¨Ù†ÙˆØ¯ Ø§Ù„Ù‚Ø¯ÙŠÙ…Ø© Ù„Ø§Ø³ØªØ¹Ø§Ø¯ØªÙ‡Ø§ Ø¹Ù†Ø¯ ØºÙŠØ§Ø¨ Ø§Ù„Ù…ÙØªØ§Ø­.
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'description', btrim(lower(item.description)),
        'unit_cost_fils', item.unit_cost_fils
      )
      order by item.line_no
    ), '[]'::jsonb)
    into v_old_items
    from public.invoice_items as item
    where item.invoice_id = v_invoice_id
      and item.user_id = v_uid;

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
    unit_cost_fils,
    line_total_fils
  )
  select
    v_invoice_id,
    v_uid,
    lines.line_no,
    lines.description,
    lines.quantity,
    lines.unit_price_fils,
    case
      when lines.has_cost_key then lines.unit_cost_fils
      else (
        -- Ù…Ø·Ø§Ø¨Ù‚Ø© Ø¨Ø§Ù„ÙˆØµÙ ÙÙ‚Ø·: ØªØ·Ø§Ø¨Ù‚ ÙˆØ§Ø­Ø¯ ÙˆØ§Ø¶Ø­ ÙŠÙØ­ÙØ¸ØŒ ÙˆØªÙƒØ±Ø§Ø± Ø¨ØªÙƒØ§Ù„ÙŠÙ Ù…Ø®ØªÙ„ÙØ© Ø£Ùˆ ØºÙŠØ§Ø¨ Ø§Ù„ØªØ·Ø§Ø¨Ù‚ => NULL
        select case
          when count(*) > 0
            and bool_and(old_item->>'unit_cost_fils' is not null)
            and count(distinct old_item->>'unit_cost_fils') = 1
          then min((old_item->>'unit_cost_fils')::bigint)
          else null
        end
        from jsonb_array_elements(v_old_items) as old_item
        where old_item->>'description' = btrim(lower(lines.description))
      )
    end,
    lines.line_total_fils
  from private.prepare_lines_with_cost(p_items) as lines;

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
      raise exception 'ØªØ¹Ø°Ø± ØªØ®ØµÙŠØµ Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø©' using errcode = '40001';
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
          'unit_cost_fils', item.unit_cost_fils,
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

-- 3) ØªØ­Ø¯ÙŠØ« import_backup Ø¨Ù†ÙØ³ Ø§Ù„ØªÙˆÙ‚ÙŠØ¹: ÙŠÙ‚Ø¨Ù„ Ø§Ù„Ù…Ù„ÙØ§Øª Ø§Ù„Ù‚Ø¯ÙŠÙ…Ø© Ø¨Ù„Ø§ ØªÙƒÙ„ÙØ©
-- (ØªÙØ®Ø²ÙŽÙ‘Ù† NULL) ÙˆØ§Ù„Ù…Ù„ÙØ§Øª Ø§Ù„Ø¬Ø¯ÙŠØ¯Ø© Ø§Ù„ØªÙŠ ØªØ­Ù…Ù„ unit_cost_fils.
-- Ø³Ù„ÙˆÙƒ shop_settings Ø£Ø¨Ù‚ÙŠ ÙƒÙ…Ø§ Ù‡Ùˆ ÙÙŠ Ø§Ù„Ø¯Ø§Ù„Ø© Ø§Ù„Ø­Ø§Ù„ÙŠØ© (on conflict do update).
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
    raise exception 'ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„' using errcode = '42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Ù…Ù„Ù Ø§Ù„Ù†Ø³Ø®Ø© Ø§Ù„Ø§Ø­ØªÙŠØ§Ø·ÙŠØ© ØªØ§Ù„Ù' using errcode = '22023';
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
      raise exception 'Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…ØªØ¬Ø± ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
    end if;
    begin
      v_default_tax := coalesce((v_settings->>'default_tax_percent')::numeric, 0);
    exception
      when others then
        raise exception 'Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
    end;
    if v_default_tax < 0 or v_default_tax > 100 or v_default_tax <> trunc(v_default_tax, 3) then
      raise exception 'Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† Ø¨ÙŠÙ† 0 Ùˆ 100' using errcode = '22023';
    end if;

    v_logo_path := nullif(btrim(coalesce(v_settings->>'logo_path', '')), '');
    if v_logo_path is not null and v_logo_path <> v_uid::text || '/logo.jpg' then
      raise exception 'Ù…Ø³Ø§Ø± Ø§Ù„Ø´Ø¹Ø§Ø± ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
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
    raise exception 'Ù…Ù„Ù Ø§Ù„Ù†Ø³Ø®Ø© Ø§Ù„Ø§Ø­ØªÙŠØ§Ø·ÙŠØ© ØªØ§Ù„Ù' using errcode = '22023';
  end if;

  for v_invoice in
    select value from jsonb_array_elements(coalesce(p_payload->'invoices', '[]'::jsonb))
  loop
    begin
      v_number := (v_invoice->>'invoice_number')::bigint;
    exception
      when others then
        raise exception 'Ø±Ù‚Ù… ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end;
    if v_number is null or v_number < 1 then
      raise exception 'Ø±Ù‚Ù… ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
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
      raise exception 'Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙÙŠ Ø§Ù„Ù…Ù„Ù Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
    end if;
    if v_phone = '' or char_length(v_phone) > 30 then
      raise exception 'Ø±Ù‚Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙÙŠ Ø§Ù„Ù…Ù„Ù Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
    end if;

    begin
      v_date := (v_invoice->>'invoice_date')::date;
      v_tax := (v_invoice->>'tax_percent')::numeric;
    exception
      when others then
        raise exception 'Ø¨ÙŠØ§Ù†Ø§Øª ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
    end;
    if v_date is null or v_tax is null or v_tax < 0 or v_tax > 100 or v_tax <> trunc(v_tax, 3) then
      raise exception 'Ø¨ÙŠØ§Ù†Ø§Øª ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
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
      unit_cost_fils,
      line_total_fils
    )
    select
      v_invoice_id,
      v_uid,
      lines.line_no,
      lines.description,
      lines.quantity,
      lines.unit_price_fils,
      lines.unit_cost_fils,
      lines.line_total_fils
    from private.prepare_lines_with_cost(coalesce(v_invoice->'items', '[]'::jsonb)) as lines;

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
        raise exception 'Ø¹Ø¯Ø§Ø¯ Ø§Ù„ÙÙˆØ§ØªÙŠØ± ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end;
    if v_requested < 1 then
      raise exception 'Ø¹Ø¯Ø§Ø¯ Ø§Ù„ÙÙˆØ§ØªÙŠØ± ÙÙŠ Ø§Ù„Ù…Ù„Ù ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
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

-- 4) Ø§Ù„ØµÙ„Ø§Ø­ÙŠØ§Øª ÙƒÙ…Ø§ ÙƒØ§Ù†Øª ØªÙ…Ø§Ù…Ø§Ù‹ (CREATE OR REPLACE ÙŠØ­ØªÙØ¸ Ø¨Ù‡Ø§ØŒ ÙˆÙ†Ø¹ÙŠØ¯ ØªØ£ÙƒÙŠØ¯Ù‡Ø§ ØµØ±Ø§Ø­Ø©Ù‹).
revoke all on function public.save_invoice(bigint, date, text, text, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.import_backup(jsonb) from public, anon, authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to authenticated;
grant execute on function public.import_backup(jsonb) to authenticated;

grant execute on function public.save_invoice(bigint, date, text, text, numeric, jsonb) to service_role;
grant execute on function public.import_backup(jsonb) to service_role;
-- Ø§Ù„Ù…Ø±Ø­Ù„Ø© 2: Ø§Ù‚ØªØ±Ø§Ø­ Ø§Ù„Ø£ØµÙ†Ø§Ù Ø§Ù„Ù…Ø¨Ø§Ø¹Ø© Ø³Ø§Ø¨Ù‚Ø§Ù‹ Ù…Ù† Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª (Ø¨Ø¯ÙˆÙ† Ø¬Ø¯ÙˆÙ„ Ù…Ù†ØªØ¬Ø§Øª).
-- Ø¯Ø§Ù„Ø© Ù‚Ø±Ø§Ø¡Ø© ÙÙ‚Ø· ØªØ¹ØªÙ…Ø¯ RLS Ø§Ù„Ø­Ø§Ù„ÙŠ Ø¹Ù„Ù‰ invoices/invoice_itemsØŒ ÙÙ„Ø§ ØªØ±Ù‰ Ø¥Ù„Ø§ Ø£ØµÙ†Ø§Ù Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ø§Ù„Ù…Ø³Ø¬Ù‘Ù„.
-- Ø¨Ø­Ø« Ø¬Ø²Ø¦ÙŠØŒ Ø¨Ø¯ÙˆÙ† ØªÙƒØ±Ø§Ø± (distinct on Ø§Ù„ÙˆØµÙ)ØŒ ÙˆØ£Ø­Ø¯Ø« Ø§Ø³ØªØ®Ø¯Ø§Ù… Ø­Ø³Ø¨ ØªØ§Ø±ÙŠØ® Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø«Ù… Ø§Ù„Ø£Ø­Ø¯Ø«.
-- Ù„Ø§ ØªÙÙ†Ø´Ø¦ Ø¬Ø¯Ø§ÙˆÙ„ ÙˆÙ„Ø§ Ø£Ø¹Ù…Ø¯Ø© ÙˆÙ„Ø§ ØªØ¹Ø¯Ù‘Ù„ Ø£ÙŠ Ø¯Ø§Ù„Ø© Ù‚Ø§Ø¦Ù…Ø©.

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
-- Ø§Ù„Ù…Ø±Ø­Ù„Ø© 3: Ø¯ÙˆØ§Ù„ Ø­ÙØ¸ ÙˆØ­Ø°Ù Ø³Ù†Ø¯Ø§Øª Ø§Ù„Ù…ØµØ±ÙˆÙØ§Øª.
-- Ø¥Ø¶Ø§ÙÙŠ ÙÙ‚Ø·: Ù„Ø§ ÙŠÙ†Ø´Ø¦ Ø¬Ø¯Ø§ÙˆÙ„ ÙˆÙ„Ø§ Ø£Ø¹Ù…Ø¯Ø© ÙˆÙ„Ø§ triggers ÙˆÙ„Ø§ Ø³ÙŠØ§Ø³Ø§Øª RLSØŒ ÙˆÙ„Ø§ ÙŠØ¹Ø¯Ù‘Ù„ Ø£ÙŠ Ø¯Ø§Ù„Ø© Ù‚Ø§Ø¦Ù…Ø©.
-- expense_number ÙŠÙØ®ØµÙŽÙ‘Øµ ØªÙ„Ù‚Ø§Ø¦ÙŠØ§Ù‹ Ø¹Ø¨Ø± trigger Ø§Ù„Ø¬Ø¯ÙˆÙ„ Ù…Ù† expense_countersØŒ
-- Ù„Ø°Ù„Ùƒ Ù„Ø§ ØªÙØ¯Ø±Ø¬ Ø§Ù„Ø¯Ø§Ù„Ø© expense_number ÙÙŠ Ø¹Ù…Ù„ÙŠØ© Ø§Ù„Ø¥Ø¯Ø±Ø§Ø¬ ÙˆÙ„Ø§ ØªØ¹Ø¯Ù‘Ù„Ù‡ Ø¹Ù†Ø¯ Ø§Ù„ØªØ¹Ø¯ÙŠÙ„.
-- ÙƒÙ„ Ø§Ù„Ù…Ø¨Ø§Ù„Øº Ø¨Ø§Ù„ÙÙ„Ø³ (bigint): 1 Ø¯.Ùƒ = 1000 ÙÙ„Ø³.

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
    raise exception 'ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„' using errcode = '42501';
  end if;
  if p_expense_date is null then
    raise exception 'ØªØ§Ø±ÙŠØ® Ø§Ù„Ù…ØµØ±ÙˆÙ Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
  end if;
  if v_category not in ('Ø¥ÙŠØ¬Ø§Ø±', 'Ø±ÙˆØ§ØªØ¨', 'ÙƒÙ‡Ø±Ø¨Ø§Ø¡ ÙˆÙ…Ø§Ø¡', 'ØµÙŠØ§Ù†Ø©', 'Ù†Ù‚Ù„', 'Ø£Ø®Ø±Ù‰') then
    raise exception 'ØªØµÙ†ÙŠÙ Ø§Ù„Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
  end if;
  if v_description = '' then
    raise exception 'Ø¨ÙŠØ§Ù† Ø§Ù„Ù…ØµØ±ÙˆÙ Ù…Ø·Ù„ÙˆØ¨' using errcode = '22023';
  end if;
  if char_length(v_description) > 500 then
    raise exception 'Ø¨ÙŠØ§Ù† Ø§Ù„Ù…ØµØ±ÙˆÙ Ø·ÙˆÙŠÙ„ Ø¬Ø¯Ø§Ù‹' using errcode = '22023';
  end if;
  if p_amount_fils is null or p_amount_fils <= 0 or p_amount_fils > 1000000000000 then
    raise exception 'Ø§Ù„Ù…Ø¨Ù„Øº ÙŠØ¬Ø¨ Ø£Ù† ÙŠÙƒÙˆÙ† Ø£ÙƒØ¨Ø± Ù…Ù† ØµÙØ±' using errcode = '22023';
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
      raise exception 'Ø³Ù†Ø¯ Ø§Ù„Ù…ØµØ±ÙˆÙ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯' using errcode = 'P0002';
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
    raise exception 'ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„' using errcode = '42501';
  end if;

  delete from public.expenses
  where id = p_expense_id
    and user_id = v_uid
  returning id into v_deleted;

  if v_deleted is null then
    raise exception 'Ø³Ù†Ø¯ Ø§Ù„Ù…ØµØ±ÙˆÙ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.save_expense(bigint, date, text, text, bigint) from public, anon, authenticated;
revoke all on function public.delete_expense(bigint) from public, anon, authenticated;

grant execute on function public.save_expense(bigint, date, text, text, bigint) to authenticated;
grant execute on function public.delete_expense(bigint) to authenticated;

grant execute on function public.save_expense(bigint, date, text, text, bigint) to service_role;
grant execute on function public.delete_expense(bigint) to service_role;
-- Ø§Ù„Ù…Ø±Ø­Ù„Ø© 5: Ø§Ø³ØªÙŠØ±Ø§Ø¯ Ø§Ù„Ù…ØµØ±ÙˆÙØ§Øª Ù…Ù† Ù…Ù„Ù JSON Ø¯ÙˆÙ† Ø­Ø°Ù Ø£Ùˆ ØªÙƒØ±Ø§Ø±.
-- Ø¥Ø¶Ø§ÙÙŠ ÙÙ‚Ø·: Ù„Ø§ ÙŠÙ†Ø´Ø¦ Ø¬Ø¯Ø§ÙˆÙ„ ÙˆÙ„Ø§ Ø£Ø¹Ù…Ø¯Ø© ÙˆÙ„Ø§ triggers ÙˆÙ„Ø§ Ø³ÙŠØ§Ø³Ø§Øª RLSØŒ ÙˆÙ„Ø§ ÙŠØ¹Ø¯Ù‘Ù„ Ø£ÙŠ Ø¯Ø§Ù„Ø© Ù‚Ø§Ø¦Ù…Ø©.
-- expense_number ÙŠÙØ®ØµÙŽÙ‘Øµ ØªÙ„Ù‚Ø§Ø¦ÙŠØ§Ù‹ Ø¹Ø¨Ø± trigger Ø§Ù„Ø¬Ø¯ÙˆÙ„ Ù…Ù† expense_countersØŒ
-- ÙÙ„Ø§ ÙŠÙØ¯Ø±Ø¬ ÙÙŠ Ø§Ù„Ø¥Ø¯Ø±Ø§Ø¬ ÙˆÙ„Ø§ ÙŠÙØ¹Ø¯ÙŽÙ‘Ù„ØŒ ÙˆÙ„Ø§ ØªÙÙ…Ø³Ù‘ expense_counters Ù…Ø¨Ø§Ø´Ø±Ø©.
-- Ø§Ù„ØªÙƒØ±Ø§Ø± ÙŠÙÙ…Ù†Ø¹ Ø¨Ù…Ø·Ø§Ø¨Ù‚Ø© (Ø§Ù„ØªØ§Ø±ÙŠØ®ØŒ Ø§Ù„ØªØµÙ†ÙŠÙØŒ Ø§Ù„Ø¨ÙŠØ§Ù†ØŒ Ø§Ù„Ù…Ø¨Ù„Øº) Ù„Ù„Ù…Ø³ØªØ®Ø¯Ù… Ù†ÙØ³Ù‡ØŒ
-- ÙˆÙŠØ´Ù…Ù„ Ø°Ù„Ùƒ Ø§Ù„ØªÙƒØ±Ø§Ø± Ø¯Ø§Ø®Ù„ Ø§Ù„Ù…Ù„Ù Ù†ÙØ³Ù‡ Ù„Ø£Ù† Ø§Ù„ØµÙÙˆÙ ØªÙØ¯Ø±Ø¬ ÙˆØ§Ø­Ø¯Ø§Ù‹ ØªÙ„Ùˆ Ø§Ù„Ø¢Ø®Ø±.
-- ÙƒÙ„ Ø§Ù„Ù…Ø¨Ø§Ù„Øº Ø¨Ø§Ù„ÙÙ„Ø³ (bigint): 1 Ø¯.Ùƒ = 1000 ÙÙ„Ø³.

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
    raise exception 'ÙŠØ¬Ø¨ ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„' using errcode = '42501';
  end if;

  if p_expenses is null then
    return jsonb_build_object('inserted', 0, 'skipped', 0);
  end if;
  if jsonb_typeof(p_expenses) <> 'array' then
    raise exception 'Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ù…ØµØ±ÙˆÙØ§Øª ØºÙŠØ± ØµØ§Ù„Ø­Ø©' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_expenses)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'ØµÙ Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;

    if btrim(coalesce(v_item->>'expense_date', '')) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'ØªØ§Ø±ÙŠØ® Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;
    begin
      v_date := (v_item->>'expense_date')::date;
    exception when others then
      raise exception 'ØªØ§Ø±ÙŠØ® Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end;

    v_category := btrim(coalesce(v_item->>'category', ''));
    if v_category not in ('Ø¥ÙŠØ¬Ø§Ø±', 'Ø±ÙˆØ§ØªØ¨', 'ÙƒÙ‡Ø±Ø¨Ø§Ø¡ ÙˆÙ…Ø§Ø¡', 'ØµÙŠØ§Ù†Ø©', 'Ù†Ù‚Ù„', 'Ø£Ø®Ø±Ù‰') then
      raise exception 'ØªØµÙ†ÙŠÙ Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;

    v_description := btrim(coalesce(v_item->>'description', ''));
    if v_description = '' or char_length(v_description) > 500 then
      raise exception 'Ø¨ÙŠØ§Ù† Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;

    if btrim(coalesce(v_item->>'amount_fils', '')) !~ '^[0-9]+$' then
      raise exception 'Ù…Ø¨Ù„Øº Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
    end if;
    v_amount_fils := (v_item->>'amount_fils')::bigint;
    if v_amount_fils <= 0 or v_amount_fils > 1000000000000 then
      raise exception 'Ù…Ø¨Ù„Øº Ù…ØµØ±ÙˆÙ ØºÙŠØ± ØµØ§Ù„Ø­' using errcode = '22023';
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

-- إعادة تحميل كاش مخطط PostgREST حتى تتعرّف الواجهة على الدوال/الأعمدة الجديدة فوراً
NOTIFY pgrst, 'reload schema';

