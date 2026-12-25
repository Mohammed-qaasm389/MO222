import { supabase } from './supabase'
import { createXlsx } from './xlsx'
import { sanitizeSearch } from '../services/invoiceService'
import { sanitizeSearch as sanitizeExpenseSearch } from '../services/expenseService'

const CHUNK = 200
const MAX_PAGES = 200
const day = () => new Date().toISOString().slice(0, 10)

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

// s: 0 = نص RTL، 1 = عنوان عريض، 2 = مبلغ بالدينار (3 خانات عشرية)
function text(value, style = 0) {
  if (value == null || value === '') return null
  return { v: String(value), s: style }
}

function money(fils, style = 2) {
  if (fils == null) return null
  return { v: Number(fils) / 1000, s: style }
}

function plain(value) {
  if (value == null || value === '') return null
  return { v: value, s: 0 }
}

async function fetchAllPages(buildRequest) {
  const rows = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * CHUNK
    const { data, error, count } = await buildRequest(from, from + CHUNK - 1)
    if (error) throw error
    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < CHUNK) break
    if (count != null && rows.length >= count) break
  }
  return rows
}

export function exportProfitReportExcel(range, data) {
  const t = data.totals
  const summary = [
    [text('البند', 1), text('المبلغ (د.ك)', 1)],
    [text('من تاريخ'), text(range.from)],
    [text('إلى تاريخ'), text(range.to)],
    [text('المبيعات'), money(t.salesFils)],
    [text('التكلفة'), money(t.costFils)],
    [text('إجمالي الربح'), money(t.profitFils)],
    [text('المصروفات'), money(t.expensesFils)],
    [text('صافي الربح'), money(t.netFils)],
    [text('فواتير غير محددة التكلفة'), plain(t.undefinedCount)],
    [text('مبيعات غير محددة التكلفة'), money(t.undefinedSalesFils)],
  ]

  const invoices = [
    [
      text('رقم الفاتورة', 1),
      text('التاريخ', 1),
      text('العميل', 1),
      text('البيع بلا ضريبة', 1),
      text('التكلفة', 1),
      text('الربح', 1),
      text('نسبة الربح من التكلفة %', 1),
      text('الحالة', 1),
    ],
    ...data.invoices.map((inv) => [
      text(inv.invoice_number),
      text(inv.invoice_date),
      text(inv.customer_name),
      money(inv.salesFils),
      money(inv.costFils),
      money(inv.profitFils),
      inv.marginPercent == null ? null : plain(Number(inv.marginPercent.toFixed(1))),
      text(inv.defined ? 'محددة' : 'غير محددة'),
    ]),
  ]

  const expenses = [
    [
      text('رقم السند', 1),
      text('التاريخ', 1),
      text('التصنيف', 1),
      text('البيان', 1),
      text('المبلغ (د.ك)', 1),
    ],
    ...data.expenses.map((e) => [
      text(e.expense_number),
      text(e.expense_date),
      text(e.category),
      text(e.description),
      money(e.amountFils),
    ]),
  ]

  const blob = createXlsx([
    { name: 'الملخص', rows: summary },
    { name: 'الفواتير', rows: invoices },
    { name: 'المصروفات', rows: expenses },
  ])
  downloadBlob(blob, `تقرير-الأرباح-${range.from}-إلى-${range.to}.xlsx`)
}

export async function exportInvoicesExcel({ search = '' } = {}) {
  const term = sanitizeSearch(search)
  const invoices = await fetchAllPages((from, to) => {
    let request = supabase
      .from('invoices')
      .select(
        'invoice_number, invoice_number_text, invoice_date, customer_name, customer_phone, subtotal_fils, tax_fils, total_fils',
        { count: 'exact' },
      )
      .order('invoice_number', { ascending: true })
      .range(from, to)
    if (term) {
      request = request.or(
        `customer_name.ilike.%${term}%,customer_phone.ilike.%${term}%,invoice_number_text.ilike.%${term}%`,
      )
    }
    return request
  })

  const rows = [
    [
      text('رقم الفاتورة', 1),
      text('التاريخ', 1),
      text('العميل', 1),
      text('الهاتف', 1),
      text('المجموع بلا ضريبة', 1),
      text('الضريبة', 1),
      text('الإجمالي', 1),
    ],
    ...invoices.map((i) => [
      text(i.invoice_number_text ?? i.invoice_number),
      text(i.invoice_date),
      text(i.customer_name),
      text(i.customer_phone),
      money(i.subtotal_fils),
      money(i.tax_fils),
      money(i.total_fils),
    ]),
  ]

  const blob = createXlsx([{ name: 'الفواتير', rows }])
  downloadBlob(blob, `الفواتير-${day()}.xlsx`)
  return invoices.length
}

export function exportInvoiceExcel(invoice) {
  const rows = [
    [text('رقم الفاتورة', 1), text(invoice.invoice_number_text)],
    [text('التاريخ', 1), text(invoice.invoice_date)],
    [text('العميل', 1), text(invoice.customer_name)],
    [text('الهاتف', 1), text(invoice.customer_phone)],
    [],
    [
      text('#', 1),
      text('الوصف', 1),
      text('الكمية', 1),
      text('السعر (د.ك)', 1),
      text('المجموع (د.ك)', 1),
    ],
    ...(invoice.items ?? []).map((item, index) => [
      plain(index + 1),
      text(item.description),
      plain(Number(item.quantity)),
      money(item.unit_price_fils),
      money(item.line_total_fils),
    ]),
    [],
    [text('المجموع', 1), money(invoice.subtotal_fils)],
    [text('الضريبة', 1), money(invoice.tax_fils)],
    [text('المجموع الكلي', 1), money(invoice.total_fils)],
  ]
  const blob = createXlsx([{ name: 'الفاتورة', rows }])
  downloadBlob(blob, `فاتورة-${invoice.invoice_number_text}.xlsx`)
}

export async function exportExpensesExcel({ search = '', from = '', to = '', category = '' } = {}) {
  const term = sanitizeExpenseSearch(search)
  const expenses = await fetchAllPages((rangeFrom, rangeTo) => {
    let request = supabase
      .from('expenses')
      .select('expense_number, expense_date, category, description, amount_fils', { count: 'exact' })
      .order('expense_date', { ascending: true })
      .order('id', { ascending: true })
      .range(rangeFrom, rangeTo)
    if (term) {
      const conditions = [`description.ilike.%${term}%`, `category.ilike.%${term}%`]
      if (/^\d+$/.test(term)) conditions.push(`expense_number.eq.${Number(term)}`)
      request = request.or(conditions.join(','))
    }
    if (category) request = request.eq('category', category)
    if (from) request = request.gte('expense_date', from)
    if (to) request = request.lte('expense_date', to)
    return request
  })

  const total = expenses.reduce((sum, e) => sum + Number(e.amount_fils ?? 0), 0)
  const rows = [
    [
      text('رقم السند', 1),
      text('التاريخ', 1),
      text('التصنيف', 1),
      text('البيان', 1),
      text('المبلغ (د.ك)', 1),
    ],
    ...expenses.map((e) => [
      text(e.expense_number),
      text(e.expense_date),
      text(e.category),
      text(e.description),
      money(e.amount_fils),
    ]),
    [],
    [text('الإجمالي', 1), null, null, null, money(total)],
  ]

  const blob = createXlsx([{ name: 'المصروفات', rows }])
  downloadBlob(blob, `المصروفات-${day()}.xlsx`)
  return expenses.length
}
