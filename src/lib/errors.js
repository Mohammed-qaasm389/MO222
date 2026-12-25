export function mapError(error) {
  if (!error) return 'حدث خطأ غير متوقع'
  const message = String(error.message || error)
  const code = String(error.code || '')
  const arabic = message.match(/[\u0600-\u06FF][^]*$/)
  if (arabic && !/stack|function|postgres/i.test(message)) {
    const text = message
      .replace(/^.*ERROR:\s*/i, '')
      .split('\n')[0]
      .trim()
    if (/[\u0600-\u06FF]/.test(text)) return text
  }
  if (
    code === 'PGRST202' ||
    /Could not find the function/i.test(message)
  ) {
    return 'الدالة المطلوبة غير موجودة في قاعدة البيانات. نفّذ ملفات SQL الجديدة أولاً.'
  }
  if (
    code === '42703' || code === 'PGRST204' ||
    /column .* does not exist|Could not find the .* column/i.test(message)
  ) {
    return 'عمود/حقل غير موجود أو كاش Supabase قديم. نفّذ ملفات SQL ثم شغّل: NOTIFY pgrst, \'reload schema\';'
  }
  if (
    code === '42501' ||
    /row-level security|permission denied/i.test(message)
  ) {
    return 'ليست لديك صلاحية لتنفيذ هذا الإجراء.'
  }
  if (code === '23502' || /violates not-null constraint/i.test(message)) {
    return 'حقل مطلوب ناقص في قاعدة البيانات (مثل رقم السند التلقائي). راجع تعريف trigger جدول المصروفات.'
  }
  if (code === '23514' || /violates check constraint/i.test(message)) {
    return 'إحدى القيم لا تطابق شروط قاعدة البيانات (التصنيف أو المبلغ).'
  }
  if (
    code === '42P01' || code === 'PGRST205' ||
    /relation .* does not exist|Could not find the table/i.test(message)
  ) {
    return 'الجدول غير موجود في قاعدة البيانات. نفّذ ملفات SQL الخاصة بالمصروفات والتكلفة أولاً.'
  }
  if (/Invalid login credentials/i.test(message)) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
  }
  if (/Email not confirmed/i.test(message)) {
    return 'البريد الإلكتروني غير مؤكد بعد'
  }
  if (/JWT|session/i.test(message) && /expired|invalid/i.test(message)) {
    return 'انتهت الجلسة. سجّل الدخول مرة أخرى.'
  }
  if (
    /quota|payload too large|entity too large|storage.*full/i.test(message) ||
    error.name === 'QuotaExceededError'
  ) {
    return 'مساحة التخزين ممتلئة. تعذر حفظ البيانات، ولم تُستبدل البيانات الحالية.'
  }
  if (
    /Failed to fetch|NetworkError|network|unavailable|ECONN|timeout|Load failed/i.test(message)
  ) {
    return 'تعذر الاتصال بالتخزين. لم يتم تغيير البيانات المحفوظة.'
  }
  if (/JSON|Unexpected token|تالف/.test(message)) {
    return 'البيانات تالفة ولا يمكن قراءتها. لم يتم تغيير البيانات الحالية.'
  }
  const detail = message
    .replace(/^.*ERROR:\s*/i, '')
    .split('\n')[0]
    .trim()
    .slice(0, 180)
  if (detail && !/stack|at\s+\w|TypeError|ReferenceError/i.test(detail)) {
    return `تعذر إكمال العملية: ${detail}`
  }
  return 'تعذر إكمال العملية. حاول مرة أخرى.'
}
