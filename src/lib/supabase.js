import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigError = !url || !key
  ? 'إعداد الاتصال غير مكتمل. أضف عنوان المشروع والمفتاح العام ثم أعد تشغيل التطبيق.'
  : ''

export const supabase = supabaseConfigError
  ? null
  : createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
