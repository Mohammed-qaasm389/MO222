import { supabase } from '../lib/supabase'

export const PAGE_SIZE = 10

export const CATEGORIES = [
  'إيجار',
  'رواتب',
  'كهرباء وماء',
  'صيانة',
  'نقل',
  'أخرى',
]

const COLUMNS =
  'id, expense_number, expense_date, category, description, amount_fils, created_at'

const isPermissionError = (error) =>
  error?.code === '42501' ||
  /row-level security|permission denied/i.test(String(error?.message ?? ''))

export function sanitizeSearch(value) {
  return String(value ?? '')
    .trim()
    .replace(/[%_,()]/g, '')
    .slice(0, 80)
}

export async function listExpenses({ page, search, from, to, category }) {
  const rangeFrom = (page - 1) * PAGE_SIZE
  const rangeTo = rangeFrom + PAGE_SIZE - 1
  let request = supabase
    .from('expenses')
    .select(COLUMNS, { count: 'exact' })
    .order('expense_date', { ascending: false })
    .order('id', { ascending: false })

  const term = sanitizeSearch(search)
  if (term) {
    const conditions = [
      `description.ilike.%${term}%`,
      `category.ilike.%${term}%`,
    ]
    if (/^\d+$/.test(term)) conditions.push(`expense_number.eq.${Number(term)}`)
    request = request.or(conditions.join(','))
  }
  if (category) request = request.eq('category', category)
  if (from) request = request.gte('expense_date', from)
  if (to) request = request.lte('expense_date', to)

  const { data, error, count } = await request.range(rangeFrom, rangeTo)
  if (error) throw error
  return { expenses: data ?? [], total: count ?? 0 }
}

export async function getExpense(expenseId) {
  const { data, error } = await supabase
    .from('expenses')
    .select(COLUMNS)
    .eq('id', expenseId)
    .maybeSingle()
  if (error) throw error
  return data
}

// نحاول RPC أولاً (security definer) لأنه لا يعتمد على سياسات INSERT/UPDATE على الجدول.
// إذا لم تكن الدالة منفذة بعد، نتراجع للإدراج/التعديل المباشر.
export async function saveExpense(payload) {
  const row = {
    expense_date: payload.expenseDate,
    category: payload.category,
    description: payload.description,
    amount_fils: payload.amountFils,
  }

  const rpc = async () => {
    const { data, error } = await supabase.rpc('save_expense', {
      p_expense_id: payload.expenseId ?? null,
      p_expense_date: payload.expenseDate,
      p_category: payload.category,
      p_description: payload.description,
      p_amount_fils: payload.amountFils,
    })
    if (error) throw error
    return data
  }

  const { data, error } = await supabase.rpc('save_expense', {
    p_expense_id: payload.expenseId ?? null,
    p_expense_date: payload.expenseDate,
    p_category: payload.category,
    p_description: payload.description,
    p_amount_fils: payload.amountFils,
  })
  if (!error) return data

  const missingRpc =
    error.code === 'PGRST202' || /Could not find the function/i.test(String(error.message ?? ''))
  const categoryValidation =
    error.code === '22023' || /category|تصنيف|ØªØµÙ†ÙŠÙ/i.test(String(error.message ?? ''))

  if (!missingRpc && !categoryValidation) {
    throw error
  }

  // تراجع: إدراج/تعديل مباشر (يتطلب سياسات RLS مناسبة على جدول expenses).
  if (payload.expenseId == null) {
    const direct = await supabase
      .from('expenses')
      .insert({ ...row, user_id: payload.userId })
      .select(COLUMNS)
      .maybeSingle()
    if (direct.error) {
      if (isPermissionError(direct.error)) {
        throw new Error(
          'لم يتم حفظ سند الصرف. نفّذ ملف supabase/ALL_IN_ONE_RUN_IN_SUPABASE_SQL_EDITOR.sql في Supabase SQL Editor (الدالة save_expense غير موجودة، والإدراج المباشر مرفوض بالسياسات).',
        )
      }
      throw direct.error
    }
    if (direct.data && direct.data.expense_number == null) {
      throw new Error(
        'لم يُخصَّص رقم سند الصرف. تحقق من trigger إسناد expense_number في جدول expenses.',
      )
    }
    return direct.data ?? { id: null }
  }

  const direct = await supabase
    .from('expenses')
    .update(row)
    .eq('id', payload.expenseId)
    .select(COLUMNS)
    .maybeSingle()
  if (direct.error) {
    if (isPermissionError(direct.error)) {
      throw new Error(
        'لم يتم تعديل سند الصرف. نفّذ ملف supabase/ALL_IN_ONE_RUN_IN_SUPABASE_SQL_EDITOR.sql في Supabase SQL Editor.',
      )
    }
    throw direct.error
  }
  if (!direct.data) {
    throw new Error('سند المصروف غير موجود أو لا تملك صلاحية تعديله.')
  }
  return direct.data
}

export async function deleteExpense(expenseId) {
  const direct = await supabase
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .select('id')

  if (!direct.error && (direct.data?.length ?? 0) > 0) return
  if (direct.error && !isPermissionError(direct.error)) throw direct.error

  const { error } = await supabase.rpc('delete_expense', { p_expense_id: expenseId })
  if (error) {
    if (error.code === 'PGRST202' || /Could not find the function/i.test(String(error.message ?? ''))) {
      throw new Error(
        'لم يتم حذف سند الصرف لأن دالة delete_expense غير موجودة في قاعدة البيانات. نفّذ ملف supabase/migrations/20261225122000_expense_functions.sql (أو الملف المجمّع ALL_IN_ONE_RUN_IN_SUPABASE_SQL_EDITOR.sql) من SQL Editor ثم أعد المحاولة.',
      )
    }
    throw error
  }
}
