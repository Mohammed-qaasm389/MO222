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
    code === '42501' ||
    /row-level security|permission denied/i.test(message)
  ) {
    return 'ليست لديك صلاحية لتنفيذ هذا الإجراء.'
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
  return 'تعذر إكمال العملية. حاول مرة أخرى.'
}
