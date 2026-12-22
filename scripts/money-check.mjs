import assert from 'node:assert/strict'
import { formatFils, formatInvoiceNumber, lineTotalFils, parseDecimalMilli, taxAmountFils } from '../src/lib/money.js'

assert.equal(formatInvoiceNumber(1), '0001')
assert.equal(formatInvoiceNumber(10000), '10000')
assert.equal(formatFils(1500), '1.500 د.ك')
assert.equal(formatFils(0), '0.000 د.ك')
assert.equal(parseDecimalMilli('1.5'), 1500)
assert.equal(parseDecimalMilli('1.2345'), null)
assert.equal(lineTotalFils(1500, 1), 2)
assert.equal(lineTotalFils(1001, 1), 1)
assert.equal(lineTotalFils(2000, 1000), 2000)
assert.equal(taxAmountFils(333, 5000), 17)
assert.equal(taxAmountFils(10, 5000), 1)
assert.equal(taxAmountFils(20, 5000), 1)
assert.equal(taxAmountFils(1, 500), 0)

console.log('money checks passed')
