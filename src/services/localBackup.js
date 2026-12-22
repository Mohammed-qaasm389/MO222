const KNOWN_KEYS = ['fawater-data', 'shop-invoices', 'invoicing-data']
const DISMISS_KEY = 'fawater-local-import-dismissed'

function storageAvailable() {
  try {
    const probe = '__fawater_probe__'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return true
  } catch (error) {
    if (error?.name === 'QuotaExceededError') return true
    return false
  }
}

export function readLocalBackup() {
  if (!storageAvailable()) {
    return { status: 'unavailable' }
  }
  try {
    if (localStorage.getItem(DISMISS_KEY) === '1') return { status: 'empty' }
  } catch {
    return { status: 'unavailable' }
  }

  for (const key of KNOWN_KEYS) {
    let raw
    try {
      raw = localStorage.getItem(key)
    } catch {
      return { status: 'unavailable' }
    }
    if (!raw) continue
    try {
      const data = JSON.parse(raw)
      const invoices = data?.invoices
      const settings = data?.settings
      if (!data || typeof data !== 'object' || (!Array.isArray(invoices) && !settings)) {
        return { status: 'corrupt', key }
      }
      return { status: 'ready', key, data }
    } catch {
      return { status: 'corrupt', key }
    }
  }
  return { status: 'empty' }
}

export function dismissLocalBackup() {
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    // الإبقاء على البيانات الأصلية حتى لو تعذر حفظ حالة الإخفاء
  }
}
