import { supabase } from '../lib/supabase'

export const PAGE_SIZE = 10

export function sanitizeSearch(value) {
  return String(value ?? '')
    .trim()
    .replace(/[%_,()]/g, '')
    .slice(0, 80)
}

export async function listInvoices({ page, search }) {
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1
  let request = supabase
    .from('invoices')
    .select(
      'id, invoice_number, invoice_number_text, invoice_date, customer_name, customer_phone, total_fils, created_at',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  const term = sanitizeSearch(search)
  if (term) {
    request = request.or(
      `customer_name.ilike.%${term}%,customer_phone.ilike.%${term}%,invoice_number_text.ilike.%${term}%`,
    )
  }

  const { data, error, count } = await request.range(from, to)
  if (error) throw error
  return { invoices: data ?? [], total: count ?? 0 }
}

export async function getInvoice(invoiceId) {
  const { data, error } = await supabase
    .from('invoices')
    .select(
      'id, invoice_number, invoice_number_text, invoice_date, customer_name, customer_phone, tax_percent, subtotal_fils, tax_fils, total_fils, created_at, invoice_items(id, line_no, description, quantity, unit_price_fils, line_total_fils)',
    )
    .eq('id', invoiceId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const items = [...(data.invoice_items ?? [])].sort((a, b) => a.line_no - b.line_no)
  return { ...data, items }
}

export async function getNextNumber() {
  const { data, error } = await supabase
    .from('invoice_counters')
    .select('next_number')
    .maybeSingle()
  if (error) throw error
  return data?.next_number ?? 1
}

export async function findCustomerByPhone(phone) {
  const { data, error } = await supabase
    .from('invoices')
    .select('customer_name, customer_phone')
    .eq('customer_phone', phone)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function saveInvoice(payload) {
  const { data, error } = await supabase.rpc('save_invoice', {
    p_invoice_id: payload.invoiceId ?? null,
    p_invoice_date: payload.invoiceDate,
    p_customer_name: payload.customerName,
    p_customer_phone: payload.customerPhone,
    p_tax_percent: payload.taxPercent,
    p_items: payload.items,
  })
  if (error) throw error
  return data
}

export async function deleteInvoice(invoiceId) {
  const { error } = await supabase.rpc('delete_invoice', { p_invoice_id: invoiceId })
  if (error) throw error
}
