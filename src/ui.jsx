import { mapError } from './lib/errors'
export const Field = ({ label, ...p }) => (
  <label className="block"><span className="mb-1 block text-sm text-slate-400">{label}</span><input className="input" {...p} /></label>
)
export const ErrorBox = ({ error, retry }) => error ? (
  <div role="alert" className="my-3 rounded-lg border border-red-500/50 p-3 text-red-300">
    {typeof error === 'string' ? error : mapError(error)}
    {retry && <button type="button" className="btn-2 ms-3" onClick={() => retry()}>أعد المحاولة</button>}
  </div>
) : null
export const Loading = () => <p className="p-6 text-center text-slate-400">جارٍ التحميل…</p>
