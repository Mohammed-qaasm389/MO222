import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSettings, saveSettings } from '../services/settingsService'
import { downloadBackup, exportBackup, importBackup } from '../services/backupService'
import { dismissLocalBackup, readLocalBackup } from '../services/localBackup'
import { queryKeys } from '../lib/queryKeys'
import { parseDecimalMilli } from '../lib/money'
import { ErrorBox, Field, Loading } from '../ui'

export default function Settings({ userId }) {
  const client = useQueryClient()
  const settings = useQuery({ queryKey: queryKeys.settings(userId), queryFn: () => getSettings(userId), staleTime: 1800000 })
  const local = useQuery({ queryKey: queryKeys.localBackup, queryFn: readLocalBackup })
  const exporting = useMutation({ mutationFn: () => exportBackup(userId), onSuccess: downloadBackup })
  const importing = useMutation({
    mutationFn: async ({ file, data }) => {
      const result = await importBackup(userId, data ?? JSON.parse(await file.text()))
      if (data) dismissLocalBackup()
      return result
    },
    onSettled: () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' }),
  })
  if (settings.error) return <ErrorBox error={settings.error} retry={settings.refetch} />
  if (settings.isPending) return <Loading />
  const run = (input) => confirm('سيتم تحديث بيانات المحل من الملف، وإضافة الفواتير والمصروفات غير الموجودة فقط دون حذف أو تكرار. متابعة؟') && importing.mutate(input)
  return (
    <div className="space-y-4">
      <ShopForm key={settings.data.updated_at ?? 'new'} userId={userId} data={settings.data} />
      <section className="card space-y-3">
        <h2 className="text-xl font-bold">النسخ الاحتياطي</h2>
        <button className="btn-2" disabled={exporting.isPending} onClick={() => exporting.mutate()}>تصدير JSON</button>
        <label className="block">استيراد من ملف
          <input className="input" type="file" accept=".json" disabled={importing.isPending} onChange={(e) => { const file = e.target.files[0]; if (file) run({ file }); e.target.value = '' }} />
        </label>
        {local.data?.status === 'ready' && <button className="btn-2" disabled={importing.isPending} onClick={() => run({ data: local.data.data })}>استيراد الفواتير المحفوظة في المتصفح</button>}
        {importing.data && <p className="text-green-400">أضيفت {importing.data.inserted} فاتورة و{importing.data.expenses_inserted} مصروف، وتم تخطي {importing.data.skipped} فاتورة و{importing.data.expenses_skipped} مصروف.</p>}
        <ErrorBox error={exporting.error || importing.error} />
      </section>
    </div>
  )
}

function ShopForm({ userId, data }) {
  const client = useQueryClient()
  const [f, setF] = useState({ name: data.shop_name, phone: data.shop_phone, tax: String(data.default_tax_percent) })
  const [logo, setLogo] = useState(null)
  const [invalid, setInvalid] = useState('')
  const save = useMutation({ mutationFn: saveSettings, onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.settings(userId) }) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  function submit(e) {
    e.preventDefault()
    const tax = parseDecimalMilli(f.tax)
    if (tax === null || tax > 100000) return setInvalid('نسبة الضريبة يجب أن تكون بين 0 و 100')
    setInvalid('')
    save.mutate({ userId, shopName: f.name, shopPhone: f.phone, defaultTaxPercent: tax / 1000, logoFile: logo })
  }
  return (
    <form onSubmit={submit} className="card space-y-3">
      <h1 className="text-2xl font-bold">إعدادات المحل</h1>
      <Field label="اسم المحل" value={f.name} onChange={set('name')} maxLength={200} required />
      <Field label="هاتف المحل" value={f.phone} onChange={set('phone')} maxLength={30} />
      <Field label="الضريبة الافتراضية %" value={f.tax} onChange={set('tax')} inputMode="decimal" />
      {data.logo_url && <img src={data.logo_url} alt="الشعار الحالي" className="h-20 rounded bg-white p-1" />}
      <Field label="الشعار" type="file" accept="image/*" onChange={(e) => setLogo(e.target.files[0])} />
      <ErrorBox error={invalid || save.error} />
      <button className="btn" disabled={save.isPending}>حفظ الإعدادات</button>
    </form>
  )
}
