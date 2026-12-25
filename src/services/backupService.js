import { supabase } from '../lib/supabase'
import { blobToDataUrl, dataUrlToBlob } from '../lib/image'
import { logoObjectPath } from './settingsService'
import { PAGE_SIZE } from './invoiceService'
import { CATEGORIES } from './expenseService'

const CHUNK = 200

async function fetchAllPages(buildRequest) {
  const rows = []
  let from = 0
  while (true) {
    const { data, error, count } = await buildRequest(from, from + CHUNK - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < CHUNK) break
    if (count != null && rows.length >= count) break
    from += CHUNK
  }
  return rows
}

async function fetchAllInvoices() {
  const invoices = await fetchAllPages((from, to) =>
    supabase
      .from('invoices')
      .select(
        'invoice_number, invoice_date, customer_name, customer_phone, tax_percent, invoice_items(line_no, description, quantity, unit_price_fils, unit_cost_fils)',
        { count: 'exact' },
      )
      .order('invoice_number', { ascending: true })
      .range(from, to),
  )
  return invoices
    .map((invoice) => ({
      invoice_number: invoice.invoice_number,
      invoice_date: invoice.invoice_date,
      customer_name: invoice.customer_name,
      customer_phone: invoice.customer_phone,
      tax_percent: invoice.tax_percent,
      items: [...(invoice.invoice_items ?? [])]
        .sort((a, b) => a.line_no - b.line_no)
        .map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unit_price_fils: item.unit_price_fils,
          unit_cost_fils: item.unit_cost_fils ?? null,
        })),
    }))
}

async function fetchAllExpenses() {
  const expenses = await fetchAllPages((from, to) =>
    supabase
      .from('expenses')
      .select('expense_number, expense_date, category, description, amount_fils', { count: 'exact' })
      .order('expense_number', { ascending: true })
      .range(from, to),
  )
  return expenses.map((e) => ({
    expense_number: e.expense_number,
    expense_date: e.expense_date,
    category: e.category,
    description: e.description,
    amount_fils: e.amount_fils,
  }))
}

export async function exportBackup(userId) {
  const [settingsResult, counterResult, invoices, expenses] = await Promise.all([
    supabase
      .from('shop_settings')
      .select('shop_name, shop_phone, default_tax_percent, logo_path')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('invoice_counters').select('next_number').maybeSingle(),
    fetchAllInvoices(),
    fetchAllExpenses(),
  ])
  if (settingsResult.error) throw settingsResult.error
  if (counterResult.error) throw counterResult.error

  let logoDataUrl = null
  if (settingsResult.data?.logo_path) {
    const downloaded = await supabase.storage.from('logos').download(settingsResult.data.logo_path)
    if (downloaded.error) {
      throw new Error('تعذر تصدير الشعار. لم يتم تنزيل ملف ناقص.')
    }
    logoDataUrl = await blobToDataUrl(downloaded.data)
  }

  return {
    version: 2,
    exported_at: new Date().toISOString(),
    settings: {
      shop_name: settingsResult.data?.shop_name ?? '',
      shop_phone: settingsResult.data?.shop_phone ?? '',
      default_tax_percent: settingsResult.data?.default_tax_percent ?? 0,
      logo_data_url: logoDataUrl,
    },
    next_number: counterResult.data?.next_number ?? 1,
    invoices,
    expenses,
  }
}

export function downloadBackup(backup) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const day = new Date().toISOString().slice(0, 10)
  link.href = url
  link.download = `نسخة-الفواتير-${day}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function numberFrom(value) {
  if (value == null || value === '') return null
  const parsed = Number(String(value).replace(/,/g, '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function costFrom(value) {
  const parsed = numberFrom(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 1000000000000 ? parsed : null
}

function amountFrom(value) {
  const parsed = numberFrom(value)
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 1000000000000 ? parsed : null
}

export function normalizeBackup(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('ملف النسخة الاحتياطية تالف')
  }
  const sourceSettings = raw.settings ?? {}
  const sourceInvoices = raw.invoices ?? raw.invoiceList
  const sourceExpenses = raw.expenses ?? raw.expenseList ?? []
  if (sourceInvoices != null && !Array.isArray(sourceInvoices)) {
    throw new Error('ملف النسخة الاحتياطية تالف')
  }
  if (!Array.isArray(sourceExpenses)) {
    throw new Error('ملف النسخة الاحتياطية تالف')
  }

  const invoices = (sourceInvoices ?? []).map((invoice) => {
    const items = invoice.items ?? invoice.lines ?? []
    if (!Array.isArray(items)) throw new Error('ملف النسخة الاحتياطية تالف')
    return {
      invoice_number: invoice.invoice_number ?? invoice.number ?? invoice.invoiceNumber,
      invoice_date: invoice.invoice_date ?? invoice.date ?? invoice.invoiceDate,
      customer_name: invoice.customer_name ?? invoice.customerName ?? '',
      customer_phone: invoice.customer_phone ?? invoice.customerPhone ?? invoice.customer_number ?? '',
      tax_percent: invoice.tax_percent ?? invoice.taxPercent ?? 0,
      items: items.map((item) => ({
        description: item.description ?? '',
        quantity: String(item.quantity ?? ''),
        unit_price_fils:
          item.unit_price_fils ??
          item.unitPriceFils ??
          (item.unitPrice != null || item.unit_price != null
            ? Math.round(numberFrom(item.unitPrice ?? item.unit_price) * 1000)
            : null),
        unit_cost_fils: costFrom(
          item.unit_cost_fils ?? item.unitCostFils ?? item.cost_fils ?? item.unitCost ?? item.cost,
        ),
      })),
    }
  })

  const expenses = sourceExpenses
    .filter((e) => e && typeof e === 'object' && !Array.isArray(e))
    .map((e) => {
      const amountFils = amountFrom(
        e.amount_fils ?? e.amountFils ??
          (e.amount != null ? Math.round(numberFrom(e.amount) * 1000) : null),
      )
      const category = String(e.category ?? '').trim()
      const description = String(e.description ?? '').trim()
      const date = e.expense_date ?? e.expenseDate ?? e.date
      if (!date || !CATEGORIES.includes(category) || !description || !amountFils) return null
      return {
        expense_date: date,
        category,
        description,
        amount_fils: amountFils,
      }
    })
    .filter(Boolean)

  const nextNumber = raw.next_number ?? raw.counter ?? raw.nextNumber ?? null
  return {
    settings: {
      shop_name: sourceSettings.shop_name ?? sourceSettings.shopName ?? '',
      shop_phone: sourceSettings.shop_phone ?? sourceSettings.shopPhone ?? '',
      default_tax_percent:
        sourceSettings.default_tax_percent ?? sourceSettings.defaultTaxPercent ?? 0,
      logo_data_url: sourceSettings.logo_data_url ?? sourceSettings.logoDataUrl ?? null,
    },
    next_number: nextNumber,
    invoices,
    expenses,
    hasLogo: Boolean(sourceSettings.logo_data_url ?? sourceSettings.logoDataUrl),
  }
}

export async function importBackup(userId, raw) {
  const normalized = normalizeBackup(raw)
  let logoPath
  if (normalized.hasLogo) {
    const blob = dataUrlToBlob(normalized.settings.logo_data_url)
    const file = new File([blob], 'logo.jpg', { type: blob.type || 'image/jpeg' })
    const { compressLogo } = await import('../lib/image')
    const compressed = await compressLogo(file)
    const path = logoObjectPath(userId)
    const uploaded = await supabase.storage.from('logos').upload(path, compressed, {
      upsert: true,
      contentType: 'image/jpeg',
      cacheControl: '3600',
    })
    if (uploaded.error) throw uploaded.error
    logoPath = path
  }

  const payload = {
    settings: {
      shop_name: normalized.settings.shop_name,
      shop_phone: normalized.settings.shop_phone,
      default_tax_percent: normalized.settings.default_tax_percent,
    },
    next_number: normalized.next_number,
    invoices: normalized.invoices,
  }
  if (logoPath) payload.settings.logo_path = logoPath

  const { data, error } = await supabase.rpc('import_backup', { p_payload: payload })
  if (error) throw error

  let expenseResult = { inserted: 0, skipped: 0 }
  if (normalized.expenses.length > 0) {
    const res = await supabase.rpc('import_expenses', { p_expenses: normalized.expenses })
    if (res.error) throw res.error
    expenseResult = res.data ?? expenseResult
  }

  return {
    ...(data ?? { inserted: 0, skipped: 0 }),
    expenses_inserted: Number(expenseResult.inserted ?? 0),
    expenses_skipped: Number(expenseResult.skipped ?? 0),
  }
}

export { PAGE_SIZE }
