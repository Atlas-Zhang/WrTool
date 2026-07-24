<script setup lang="ts">
import { FileCode2, FilePlus2, Upload } from 'lucide-vue-next'
import { computed, onMounted, reactive, ref, watch } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { user } from '@/lib/auth'
import {
  applyTheme,
  builtinMarkdownTemplates,
  defaultTheme,
  getTheme,
  listMarkdownStyleTemplates,
  saveMarkdownStyleTemplate,
  saveTheme,
  uploadThemeFont,
} from '@/lib/theme'
import type { MarkdownStyleTemplate } from '@/lib/types'

const saved = ref('Loaded')
const templateName = ref('')
const templates = ref<MarkdownStyleTemplate[]>([])
const fontUploadStatus = ref('')
const theme = reactive({ ...defaultTheme })
let saveTimer: number | undefined

onMounted(async () => {
  if (!user.value) return
  const existing = await getTheme(user.value.id)
  Object.assign(theme, existing ?? defaultTheme)
  templates.value = await listMarkdownStyleTemplates(user.value.id)
  applyTheme(theme)
})

const allTemplates = computed(() => [
  ...builtinMarkdownTemplates.map((template) => ({
    id: `builtin-${template.name}`,
    name: template.name,
    css: template.css,
    font_family: null,
    font_url: null,
    builtin: true,
  })),
  ...templates.value.map((template) => ({ ...template, builtin: false })),
])
const cssLineNumbers = computed(() =>
  Array.from({ length: Math.max(theme.markdown_css.split('\n').length, 1) }, (_, index) => index + 1),
)
const highlightedCss = computed(() => highlightCss(theme.markdown_css))

function applyTemplate(css: string) {
  theme.markdown_css = formatCss(css)
}

async function saveCurrentTemplate() {
  if (!user.value || !templateName.value.trim()) return
  saved.value = 'Saving template...'
  const template = await saveMarkdownStyleTemplate(user.value.id, {
    name: templateName.value.trim(),
    css: theme.markdown_css,
    font_family: null,
    font_url: null,
  })
  templates.value = [template, ...templates.value]
  templateName.value = ''
  saved.value = 'Template saved'
}

async function uploadFont(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !user.value) return
  fontUploadStatus.value = 'Uploading font...'
  const font = await uploadThemeFont(user.value.id, file)
  theme.markdown_css = `${font.css}\n\n${theme.markdown_css}`.trim()
  fontUploadStatus.value = `Font ready: ${font.fontFamily}`
  input.value = ''
}

function formatCurrentCss() {
  theme.markdown_css = formatCss(theme.markdown_css)
}

function formatCss(css: string) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, (match) => `\n${match}\n`)
    .replace(/\s*{\s*/g, ' {\n  ')
    .replace(/;\s*/g, ';\n  ')
    .replace(/\s*}\s*/g, '\n}\n\n')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim()
      if (!trimmed) return ''
      if (trimmed === '}') return '}'
      if (trimmed.endsWith('{')) return trimmed
      if (trimmed.startsWith('/*')) return trimmed
      return `  ${trimmed}`
    })
    .join('\n')
    .replace(/\{\n\s{2}}/g, '{}')
    .trim()
}

function highlightCss(css: string) {
  return escapeHtml(css)
    .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tok-comment">$1</span>')
    .replace(/([.#]?[a-zA-Z_][\w-]*(?:\s*,\s*[.#]?[a-zA-Z_][\w-]*)*)(\s*\{)/g, '<span class="tok-selector">$1</span>$2')
    .replace(/([\w-]+)(\s*:)/g, '<span class="tok-property">$1</span>$2')
    .replace(/(:\s*)([^;\n}]+)/g, '$1<span class="tok-value">$2</span>')
    .replace(/(@font-face|@media|@supports|@keyframes)/g, '<span class="tok-at">$1</span>')
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

watch(
  theme,
  () => {
    applyTheme(theme)
    saved.value = 'Theme changed'
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(async () => {
      if (!user.value) return
      saved.value = 'Saving...'
      await saveTheme(user.value.id, theme)
      saved.value = 'Saved'
    }, 700)
  },
  { deep: true },
)
</script>

<template>
  <AppShell>
    <header class="header">
      <h1>Theme</h1>
      <p>{{ saved }}</p>
    </header>

    <section class="settings">
      <label>
        Mode
        <select v-model="theme.mode">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="reader">Reader</option>
        </select>
      </label>
      <label>
        Accent
        <input v-model="theme.accent" type="color" />
      </label>
      <label>
        Font
        <select v-model="theme.font_family">
          <option value='Georgia, "Times New Roman", serif'>Serif</option>
          <option value='Inter, ui-sans-serif, system-ui, sans-serif'>Sans</option>
          <option value='"SFMono-Regular", Consolas, monospace'>Mono</option>
        </select>
      </label>
      <label>
        Font size
        <input v-model.number="theme.font_size" type="range" min="15" max="24" />
      </label>
      <label>
        Reading width
        <input v-model.number="theme.reading_width" type="range" min="560" max="980" step="20" />
      </label>
      <section class="wide css-panel">
        <div class="css-panel-header">
          <div>
            <h2>Markdown CSS</h2>
            <p>Scoped to rendered Markdown content.</p>
          </div>
          <button type="button" @click="formatCurrentCss"><FileCode2 :size="18" />Format CSS</button>
        </div>
        <div class="code-editor">
          <div class="line-numbers" aria-hidden="true">
            <span v-for="line in cssLineNumbers" :key="line">{{ line }}</span>
          </div>
          <pre class="highlight" aria-hidden="true" v-html="highlightedCss"></pre>
          <textarea
            v-model="theme.markdown_css"
            aria-label="Markdown CSS"
            spellcheck="false"
            placeholder="h1 { font-size: 2rem; }\np { line-height: 1.9; }\nimg { display: block; margin: 1rem auto; max-width: 80%; }"
          ></textarea>
        </div>
      </section>
      <div class="wide template-actions">
        <input v-model="templateName" type="text" placeholder="Template name" />
        <button type="button" :disabled="!templateName.trim()" @click="saveCurrentTemplate">
          <FilePlus2 :size="18" />Save template
        </button>
        <label class="font-upload">
          <Upload :size="18" />Upload font
          <input type="file" accept=".woff2,.woff,.ttf,.otf,font/*" @change="uploadFont" />
        </label>
        <span>{{ fontUploadStatus }}</span>
      </div>
      <section class="wide templates">
        <h2>Style Templates</h2>
        <button v-for="template in allTemplates" :key="template.id" type="button" @click="applyTemplate(template.css)">
          <strong>{{ template.name }}</strong>
          <span>{{ template.builtin ? 'Built in' : 'Saved' }}</span>
        </button>
      </section>
    </section>

    <article class="preview markdown-scope">
      <h2>Preview</h2>
      <p>The editor uses these values for writing and reading. Settings are stored per account.</p>
      <img alt="Preview" src="https://placehold.co/640x260/eee9de/287a6a?text=Markdown+image" />
    </article>
  </AppShell>
</template>

<style scoped>
.header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  max-width: 980px;
  margin: 0 auto 26px;
}

h1,
h2,
p {
  margin: 0;
}

h1 {
  font-size: clamp(34px, 6vw, 54px);
  line-height: 1;
}

p {
  color: var(--muted);
}

.settings {
  display: grid;
  max-width: 980px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0 auto;
}

label {
  display: grid;
  gap: 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 18px;
  color: var(--muted);
}

label.wide {
  grid-column: 1 / -1;
}

.css-panel {
  grid-column: 1 / -1;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 18px;
}

.css-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.css-panel-header h2,
.css-panel-header p {
  margin: 0;
}

.css-panel-header p {
  color: var(--muted);
  font-size: 13px;
}

.css-panel-header button {
  display: flex;
  min-height: 38px;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}

select,
input[type='range'],
input[type='text'],
textarea {
  width: 100%;
}

input[type='text'] {
  min-height: 42px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  outline: none;
  padding: 8px 10px;
}

textarea {
  min-height: 180px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  outline: none;
  padding: 12px;
  resize: vertical;
}

.code-editor {
  position: relative;
  display: grid;
  min-height: 280px;
  grid-template-columns: 48px minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #171a1f;
}

.line-numbers {
  display: grid;
  align-content: start;
  gap: 0;
  border-right: 1px solid #303640;
  background: #12151a;
  color: #6f7785;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 13px;
  line-height: 1.65;
  padding: 12px 10px;
  text-align: right;
  user-select: none;
}

.highlight,
.code-editor textarea {
  grid-column: 2;
  grid-row: 1;
  min-height: 280px;
  margin: 0;
  border: 0;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 13px;
  line-height: 1.65;
  padding: 12px 14px;
  white-space: pre-wrap;
  word-break: break-word;
}

.highlight {
  overflow: hidden;
  color: #d6deeb;
  pointer-events: none;
}

.highlight :deep(.tok-comment) {
  color: #7f8c98;
}

.highlight :deep(.tok-selector) {
  color: #82aaff;
}

.highlight :deep(.tok-property) {
  color: #addb67;
}

.highlight :deep(.tok-value) {
  color: #f78c6c;
}

.highlight :deep(.tok-at) {
  color: #c792ea;
}

.code-editor textarea {
  position: relative;
  z-index: 1;
  overflow: auto;
  background: transparent;
  caret-color: #ffffff;
  color: transparent;
  outline: none;
  resize: vertical;
}

.code-editor textarea::selection {
  background: rgb(120 150 220 / 32%);
  color: transparent;
}

input[type='color'] {
  width: 64px;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
}

.preview {
  max-width: var(--reading-width);
  margin: 24px auto 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
  padding: 24px;
}

.preview h2 {
  margin-bottom: 8px;
}

.preview img {
  max-width: 100%;
  height: auto;
}

.template-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto minmax(120px, 1fr);
  align-items: center;
  gap: 10px;
}

.template-actions button,
.font-upload {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  padding: 8px 12px;
}

.font-upload input {
  display: none;
}

.template-actions span {
  color: var(--muted);
  font-size: 13px;
}

.templates {
  display: grid;
  gap: 10px;
}

.templates h2 {
  margin: 0;
}

.templates button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  text-align: left;
}

.templates span {
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 760px) {
  .settings {
    grid-template-columns: 1fr;
  }

  .template-actions {
    grid-template-columns: 1fr;
  }

  .css-panel-header {
    align-items: stretch;
    flex-direction: column;
  }

  .code-editor {
    grid-template-columns: 40px minmax(0, 1fr);
  }
}
</style>
