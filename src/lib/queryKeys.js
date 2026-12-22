export const queryKeys = {
  session: ['session'],
  settings: (userId) => ['settings', userId],
  invoices: (userId, page, search) => ['invoices', userId, page, search],
  invoice: (userId, invoiceId) => ['invoice', userId, invoiceId],
  nextNumber: (userId) => ['next-number', userId],
  customer: (userId, phone) => ['customer', userId, phone],
  localBackup: ['local-backup'],
}
