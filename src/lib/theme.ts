import type { ThemeSettings } from './types'
import { writeAudit } from './articles'
import { supabase } from './supabase'

export const defaultTheme = {
  mode: 'light' as const,
  accent: '#1f7a68',
  font_family: 'Georgia, "Times New Roman", serif',
  font_size: 18,
  reading_width: 760,
  markdown_css: '',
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

export function applyTheme(
  theme: Pick<ThemeSettings, 'mode' | 'accent' | 'font_family' | 'font_size' | 'reading_width' | 'markdown_css'>,
) {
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
  applyMarkdownCss(theme.markdown_css)
}

function applyMarkdownCss(css: string) {
  const styleId = 'wrtool-markdown-css'
  let style = document.getElementById(styleId) as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = styleId
    document.head.appendChild(style)
  }
  style.textContent = scopeMarkdownCss(css)
}

function scopeMarkdownCss(css: string) {
  const safeCss = css
    .replace(/@import[^;]+;/gi, '')
    .replace(/url\s*\(\s*(['"]?)javascript:[^)]+\)/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/behavior\s*:[^;]+;?/gi, '')

  return safeCss
    .split('}')
    .map((block) => {
      const [selectorPart, body] = block.split('{')
      if (!selectorPart || !body) return ''
      const selector = selectorPart.trim()
      if (!selector || selector.startsWith('@')) return ''
      const scopedSelector = selector
        .split(',')
        .map((part) => `.markdown-scope ${part.trim()}`)
        .join(', ')
      return `${scopedSelector} { ${body.trim()} }`
    })
    .filter(Boolean)
    .join('\n')
}
