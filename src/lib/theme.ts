import type { MarkdownStyleTemplate, ThemeSettings } from './types'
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

export const builtinMarkdownTemplates = [
  {
    name: 'Typora Clean',
    css: `h1 { font-size: 2.2rem; margin: 1.4rem 0 0.8rem; }
h2 { font-size: 1.55rem; margin: 1.2rem 0 0.6rem; border-bottom: 1px solid var(--border); padding-bottom: 0.25rem; }
p { line-height: 1.9; margin: 0.75rem 0; }
blockquote { border-left: 3px solid var(--accent); color: var(--muted); margin: 1rem 0; padding-left: 1rem; }
img { display: block; max-width: 88%; margin: 1.2rem auto; border-radius: 8px; }
code { background: var(--surface-alt); border-radius: 4px; padding: 0.1rem 0.3rem; }`,
  },
  {
    name: 'Magazine',
    css: `h1 { font-size: 2.45rem; line-height: 1.05; margin: 1.5rem 0 1rem; }
h2 { font-size: 1.7rem; margin-top: 1.4rem; }
p { line-height: 1.85; margin: 0.85rem 0; }
strong { color: var(--accent); }
img { width: 100%; margin: 1.4rem 0; border-radius: 4px; }
table { font-size: 0.92em; }`,
  },
  {
    name: 'Technical Notes',
    css: `h1, h2, h3 { font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
h1 { font-size: 2rem; }
h2 { font-size: 1.35rem; margin-top: 1.35rem; }
p, li { line-height: 1.75; }
pre { background: #1f2328; color: #f6f8fa; border-radius: 8px; padding: 1rem; }
img { max-width: 100%; border: 1px solid var(--border); border-radius: 8px; }`,
  },
]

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

export async function listMarkdownStyleTemplates(userId: string): Promise<MarkdownStyleTemplate[]> {
  const { data, error } = await supabase
    .from('markdown_style_templates')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return data as MarkdownStyleTemplate[]
}

export async function saveMarkdownStyleTemplate(
  userId: string,
  template: Pick<MarkdownStyleTemplate, 'name' | 'css' | 'font_family' | 'font_url'>,
): Promise<MarkdownStyleTemplate> {
  const { data, error } = await supabase
    .from('markdown_style_templates')
    .insert({ user_id: userId, ...template })
    .select('*')
    .single()
  if (error) throw error
  await writeAudit('markdown_template_saved', 'markdown_style_template', data.id)
  return data as MarkdownStyleTemplate
}

export async function uploadThemeFont(userId: string, file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'font'
  const fontFamily = file.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]/g, '-')
  const path = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('theme-fonts').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw error

  const { data } = supabase.storage.from('theme-fonts').getPublicUrl(path)
  await writeAudit('font_uploaded', 'theme_font', null, { storage_path: path, font_family: fontFamily })
  return {
    fontFamily,
    publicUrl: data.publicUrl,
    css: `@font-face {
  font-family: "${fontFamily}";
  src: url("${data.publicUrl}") format("${fontFormat(extension)}");
  font-display: swap;
}

body, p, li {
  font-family: "${fontFamily}", var(--reading-font);
}`,
  }
}

function fontFormat(extension: string) {
  if (extension === 'woff2') return 'woff2'
  if (extension === 'woff') return 'woff'
  if (extension === 'otf') return 'opentype'
  if (extension === 'ttf') return 'truetype'
  return extension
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

  const globalRules = safeCss
    .split('}')
    .filter((block) => block.trim().startsWith('@font-face') && block.includes('{'))
    .map((block) => `${block}}`)
    .join('\n')

  const scopedRules = safeCss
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

  return `${globalRules}\n${scopedRules}`
}
