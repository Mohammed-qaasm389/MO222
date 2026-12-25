import { supabase } from '../lib/supabase'
import { lineCostFils, parseDecimalMilli } from '../lib/money'

// PostgREST يحدّ الاستجابة بـ 1000 صف افتراضياً؛ نجلب على دفعات أصغر
// حتى تشمل المجاميع كل بيانات الفترة لا أول 1000 صف فقط.
const CHUNK = 200
const MAX_PAGES = 200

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

export async function getProfitReport({ from, to }) {
  const [invoiceRows, expenseRows] = await Promise.all([
    fetchAllPages((rangeFrom, rangeTo) =>
      supabase
        .from('invoices')
        .select(
          'id, invoice_number, invoice_number_text, invoice_date, customer_name, subtotal_fils, tax_fils, total_fils, invoice_items(id, quantity, unit_cost_fils)',
          { count: 'exact' },
        )
        .gte('invoice_date', from)
        .lte('invoice_date', to)
        .order('invoice_date', { ascending: true })
        .order('invoice_number', { ascending: true })
        .range(rangeFrom, rangeTo),
    ),
    fetchAllPages((rangeFrom, rangeTo) =>
      supabase
        .from('expenses')
        .select(
          'id, expense_number, expense_date, category, description, amount_fils',
          { count: 'exact' },
        )
        .gte('expense_date', from)
        .lte('expense_date', to)
        .order('expense_date', { ascending: true })
        .order('id', { ascending: true })
        .range(rangeFrom, rangeTo),
    ),
  ])

  const invoices = invoiceRows.map((inv) => {
    const items = inv.invoice_items ?? []
    const defined =
      items.length > 0 &&
      items.every((item) => item.unit_cost_fils != null && item.unit_cost_fils !== '')
    const costFils = items.reduce((sum, item) => {
      const qtyMilli = parseDecimalMilli(String(item.quantity))
      return sum + (lineCostFils(qtyMilli, item.unit_cost_fils) ?? 0)
    }, 0)
    const salesFils = Number(inv.subtotal_fils ?? 0)
    const profitFils = defined ? salesFils - costFils : null
    const marginPercent =
      defined && costFils !== 0 ? (profitFils * 100) / costFils : null
    return {
      ...inv,
      items,
      salesFils,
      costFils: defined ? costFils : null,
      profitFils,
      marginPercent,
      defined,
    }
  })

  const definedInvoices = invoices.filter((inv) => inv.defined)
  const undefinedInvoices = invoices.filter((inv) => !inv.defined)
  const sum = (list, pick) => list.reduce((total, row) => total + pick(row), 0)

  const salesFils = sum(invoices, (inv) => inv.salesFils)
  const definedSalesFils = sum(definedInvoices, (inv) => inv.salesFils)
  const costFils = sum(definedInvoices, (inv) => inv.costFils)
  const profitFils = sum(definedInvoices, (inv) => inv.profitFils)
  const expensesFils = sum(expenseRows, (e) => Number(e.amount_fils ?? 0))
  const netFils = profitFils - expensesFils

  const expenses = expenseRows.map((e) => ({
    ...e,
    amountFils: Number(e.amount_fils ?? 0),
  }))

  return {
    invoices,
    expenses,
    totals: {
      salesFils,
      definedSalesFils,
      costFils,
      profitFils,
      expensesFils,
      netFils,
      undefinedCount: undefinedInvoices.length,
      undefinedSalesFils: sum(undefinedInvoices, (inv) => inv.salesFils),
    },
  }
}
