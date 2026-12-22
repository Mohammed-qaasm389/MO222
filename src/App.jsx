import { useEffect } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { supabase, supabaseConfigError } from './lib/supabase'
import { queryClient } from './lib/queryClient'
import { queryKeys } from './lib/queryKeys'
import { getSession, signOut } from './services/authService'
import { ErrorBox, Loading } from './ui'
import Login from './pages/Login'
import Invoices from './pages/Invoices'
import InvoiceForm from './pages/InvoiceForm'
import InvoiceView from './pages/InvoiceView'
import Settings from './pages/Settings'

export default function App() {
  const session = useQuery({ queryKey: queryKeys.session, queryFn: getSession, enabled: !!supabase, staleTime: Infinity })
  const logout = useMutation({ mutationFn: signOut })
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const old = queryClient.getQueryData(queryKeys.session)
      if (old?.user.id !== next?.user.id) queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
      queryClient.setQueryData(queryKeys.session, next)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (supabaseConfigError) return <ErrorBox error={supabaseConfigError} />
  if (session.isPending) return <Loading />
  if (session.error) return <ErrorBox error={session.error} retry={session.refetch} />
  if (!session.data) return <Login />
  const userId = session.data.user.id
  const link = ({ isActive }) => (isActive ? 'btn' : 'btn-2')
  return (
    <div className="mx-auto max-w-4xl p-4">
      <nav className="no-print mb-6 flex flex-wrap gap-2">
        <NavLink to="/" end className={link}>الفواتير</NavLink>
        <NavLink to="/new" className={link}>فاتورة جديدة</NavLink>
        <NavLink to="/settings" className={link}>إعدادات المحل</NavLink>
        <button className="btn-2 ms-auto" disabled={logout.isPending} onClick={() => logout.mutate()}>تسجيل الخروج</button>
      </nav>
      <ErrorBox error={logout.error} />
      <Routes>
        <Route path="/" element={<Invoices userId={userId} />} />
        <Route path="/new" element={<InvoiceForm key="new" userId={userId} />} />
        <Route path="/edit/:id" element={<InvoiceForm key="edit" userId={userId} />} />
        <Route path="/invoice/:id" element={<InvoiceView userId={userId} />} />
        <Route path="/settings" element={<Settings userId={userId} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}
