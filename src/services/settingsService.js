import { supabase } from '../lib/supabase'
import { compressLogo } from '../lib/image'

export function logoObjectPath(userId) {
  return `${userId}/logo.jpg`
}

export async function getSettings(userId) {
  const { data, error } = await supabase
    .from('shop_settings')
    .select('user_id, shop_name, shop_phone, default_tax_percent, logo_path, updated_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error

  const settings = data ?? {
    user_id: userId,
    shop_name: '',
    shop_phone: '',
    default_tax_percent: 0,
    logo_path: null,
    updated_at: null,
  }

  let logoUrl = ''
  if (settings.logo_path) {
    const signed = await supabase.storage.from('logos').createSignedUrl(settings.logo_path, 60 * 60 * 2)
    if (!signed.error) logoUrl = signed.data?.signedUrl ?? ''
  }

  return { ...settings, logo_url: logoUrl }
}

export async function saveSettings({ userId, shopName, shopPhone, defaultTaxPercent, logoFile }) {
  const payload = {
    user_id: userId,
    shop_name: shopName.trim(),
    shop_phone: shopPhone.trim(),
    default_tax_percent: defaultTaxPercent,
  }

  if (logoFile) {
    const blob = await compressLogo(logoFile)
    const path = logoObjectPath(userId)
    const uploaded = await supabase.storage.from('logos').upload(path, blob, {
      upsert: true,
      contentType: 'image/jpeg',
      cacheControl: '3600',
    })
    if (uploaded.error) throw uploaded.error
    payload.logo_path = path
  }

  const { error } = await supabase.from('shop_settings').upsert(payload)
  if (error) throw error
}
