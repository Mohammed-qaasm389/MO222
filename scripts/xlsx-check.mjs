import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createXlsx } from '../src/lib/xlsx.js'

const blob = createXlsx([
  {
    name: 'الملخص',
    rows: [
      [{ v: 'البند', s: 1 }, { v: 'المبلغ', s: 1 }],
      [{ v: 'المبيعات', s: 0 }, { v: 125.5, s: 2 }],
      [{ v: ' <خاص & ">("', s: 0 }, null],
    ],
  },
  {
    name: 'الفواتير',
    rows: [
      [{ v: 'رقم الفاتورة', s: 1 }, { v: 'العميل', s: 1 }],
      [{ v: 1, s: 0 }, { v: 'أحمد محمد', s: 0 }],
    ],
  },
])

assert.equal(blob.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
const bytes = Buffer.from(await blob.arrayBuffer())
assert.equal(bytes.readUInt32LE(0), 0x04034b50)
const out = process.argv[2] || 'xlsx-sample.xlsx'
await writeFile(out, bytes)
console.log(`xlsx checks passed: ${bytes.length} bytes -> ${out}`)
