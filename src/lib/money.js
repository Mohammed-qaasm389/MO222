export function formatInvoiceNumber(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1) return '—'
  return String(number).padStart(4, '0')
}

export function formatFils(fils) {
  const value = Number(fils)
  if (!Number.isInteger(value)) return '—'
  const negative = value < 0
  const abs = Math.abs(value)
  const dinar = Math.floor(abs / 1000)
  const fraction = String(abs % 1000).padStart(3, '0')
  return `${negative ? '-' : ''}${dinar}.${fraction} د.ك`
}

export function parseDecimalMilli(input, scale = 3) {
  const raw = String(input ?? '').trim().replace(/,/g, '.')
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null
  const [whole, fraction = ''] = raw.split('.')
  if (fraction.length > scale) return null
  const milli = Number(whole) * 10 ** scale + Number(fraction.padEnd(scale, '0'))
  if (!Number.isSafeInteger(milli)) return null
  return milli
}

export function milliToInput(milli, scale = 3) {
  const value = Number(milli)
  if (!Number.isSafeInteger(value) || value < 0) return ''
  const factor = 10 ** scale
  const whole = Math.floor(value / factor)
  const fraction = String(value % factor).padStart(scale, '0')
  return `${whole}.${fraction}`
}

export function lineTotalFils(quantityMilli, unitPriceFils) {
  if (!Number.isSafeInteger(quantityMilli) || !Number.isSafeInteger(unitPriceFils)) return null
  if (quantityMilli <= 0 || unitPriceFils < 0) return null
  const numerator = quantityMilli * unitPriceFils
  if (!Number.isSafeInteger(numerator)) return null
  return Math.floor((numerator + 500) / 1000)
}

export function taxAmountFils(subtotalFils, taxMilli) {
  if (!Number.isSafeInteger(subtotalFils) || !Number.isSafeInteger(taxMilli)) return null
  if (subtotalFils < 0 || taxMilli < 0) return null
  const numerator = subtotalFils * taxMilli
  if (!Number.isSafeInteger(numerator)) return null
  return Math.floor((numerator + 50000) / 100000)
}

export function todayInputValue() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function formatDate(value) {
  if (!value) return '—'
  const [year, month, day] = String(value).slice(0, 10).split('-')
  if (!year || !month || !day) return String(value)
  return `${day}/${month}/${year}`
}
