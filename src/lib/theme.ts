import type { ThemeSettings } from './types'
import { writeAudit } from './articles'
import { supabase } from './supabase'

export const defaultTheme = {
  mode: 'light' as const,
  accent: '#1f7a68',
  font_family: 'Georgia, "Times New Roman", serif',
  font_size: 18,
  reading_width: 760,
}

export async function getTheme(userId: string): Promise<ThemeSettings | null> {
  const { data, error } = await supabase.from('themes').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data as ThemeSettings | null
}

export async function saveTheme(
  userId: string,
  theme: Omit<ThemeSettings, 'id' | 'user_id' | 'updated_at'>,
): Promise<ThemeSettings> {
  const { data, error } = await supabase
    .from('themes')
    .upsert({ user_id: userId, ...theme, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select('*')
    .single()

  if (error) throw error
  await writeAudit('theme_updated', 'theme', data.id)
  return data as ThemeSettings
}

export function applyTheme(theme: Pick<ThemeSettings, 'mode' | 'accent' | 'font_family' | 'font_size' | 'reading_width'>) {
  const root = document.documentElement
  const dark = theme.mode === 'dark'
  const reader = theme.mode === 'reader'

  root.style.setProperty('--bg', dark ? '#171817' : reader ? '#fbfaf6' : '#f6f3ef')
  root.style.setProperty('--surface', dark ? '#242622' : '#fffdf9')
  root.style.setProperty('--surface-alt', dark ? '#31342f' : '#ece7df')
  root.style.setProperty('--text', dark ? '#f5f1ea' : '#202124')
  root.style.setProperty('--muted', dark ? '#b7aea4' : '#6a6258')
  root.style.setProperty('--border', dark ? '#4a4f47' : '#d8d0c5')
  root.style.setProperty('--accent', theme.accent)
  root.style.setProperty('--accent-strong', theme.accent)
  root.style.setProperty('--reading-font', theme.font_family)
  root.style.setProperty('--reading-size', `${theme.font_size}px`)
  root.style.setProperty('--reading-width', `${theme.reading_width}px`)
}
