<script setup lang="ts">
import Editor from '@toast-ui/editor'
import '@toast-ui/editor/dist/toastui-editor.css'
import '@toast-ui/editor/dist/theme/toastui-editor-dark.css'
import { Archive, Code2, Crosshair, ImagePlus, ListTree, Save, Type } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import {
  archiveArticle,
  createDraftSnapshot,
  getArticle,
  getContentStats,
  saveArticle,
  uploadArticleImage,
} from '@/lib/articles'
import type { Article } from '@/lib/types'

type EditorMode = 'wysiwyg' | 'markdown'

interface OutlineItem {
  id: string
  level: number
  text: string
}

const route = useRoute()
const router = useRouter()
const article = ref<Article | null>(null)
const title = ref('')
const content = ref('')
const status = ref('Loading...')
const saving = ref(false)
const uploading = ref(false)
const mode = ref<EditorMode>('wysiwyg')
const outlineOpen = ref(true)
const focusMode = ref(false)
const typewriterMode = ref(false)
const editorRoot = ref<HTMLElement | null>(null)
let editor: Editor | null = null
let saveTimer: number | undefined
let snapshotTimer: number | undefined
let syncingFromEditor = false
const allowedHtmlTags = new Set([
  'a',
  'abbr',
  'b',
  'blockquote',
  'br',
  'code',
  'del',
  'div',
  'em',
  'font',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'kbd',
  'li',
  'mark',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
])
const allowedHtmlAttrs = new Set(['alt', 'class', 'colspan', 'color', 'face', 'href', 'rowspan', 'src', 'style', 'target', 'title'])

const stats = computed(() => getContentStats(content.value))
const canSave = computed(() => Boolean(article.value && !saving.value))
const editorTheme = computed(() => (document.documentElement.style.getPropertyValue('--bg').trim() === '#171817' ? 'dark' : 'default'))
const outline = computed<OutlineItem[]>(() => {
  const rows = content.value.match(/^#{1,6}\s+.+$/gm) ?? []
  return rows.map((row, index) => {
    const marker = row.match(/^#+/)?.[0] ?? '#'
    return {
      id: `heading-${index}`,
      level: marker.length,
      text: row.replace(/^#{1,6}\s+/, '').replace(/[*_`~]/g, ''),
    }
  })
})

async function load() {
  const loaded = await getArticle(String(route.params.id))
  article.value = loaded
  title.value = loaded.title
  content.value = loaded.content
  await nextTick()
  mountEditor()
  status.value = 'Saved'
}

function mountEditor() {
  if (!editorRoot.value || editor) return

  editor = new Editor({
    el: editorRoot.value,
    height: '68vh',
    initialEditType: mode.value,
    initialValue: content.value,
    previewStyle: 'tab',
    theme: editorTheme.value,
    usageStatistics: false,
    hideModeSwitch: true,
    customHTMLSanitizer: sanitizeAllowedHtml,
    toolbarItems: [
      ['heading', 'bold', 'italic', 'strike'],
      ['hr', 'quote'],
      ['ul', 'ol', 'task'],
      ['table', 'link'],
      ['code', 'codeblock'],
    ],
    hooks: {
      addImageBlobHook: async (blob, callback) => {
        if (!article.value || !(blob instanceof File)) return
        uploading.value = true
        const image = await uploadArticleImage(article.value, blob)
        callback(image.public_url, image.alt_text)
        uploading.value = false
      },
    },
    events: {
      change: () => {
        syncingFromEditor = true
        content.value = editor?.getMarkdown() ?? ''
        syncingFromEditor = false
      },
    },
  })
}

function scheduleSave() {
  status.value = 'Draft changed'
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    void persist()
  }, 800)
}

function scheduleSnapshot() {
  window.clearTimeout(snapshotTimer)
  snapshotTimer = window.setTimeout(() => {
    void snapshot()
  }, 60000)
}

async function persist() {
  if (!article.value || saving.value) return
  saving.value = true
  status.value = 'Saving...'
  const saved = await saveArticle({
    id: article.value.id,
    title: title.value.trim() || 'Untitled',
    content: editor?.getMarkdown() ?? content.value,
  })
  article.value = saved
  title.value = saved.title
  content.value = saved.content
  status.value = `Saved ${new Date().toLocaleTimeString()}`
  saving.value = false
}

async function snapshot() {
  if (!article.value) return
  await persist()
  if (!article.value) return
  await createDraftSnapshot(article.value)
}

async function archiveCurrent() {
  if (!article.value) return
  await persist()
  await archiveArticle(article.value.id)
  await router.push('/')
}

function switchMode(nextMode: EditorMode) {
  if (!editor || mode.value === nextMode) return
  mode.value = nextMode
  editor.changeMode(nextMode, true)
  editor.focus()
}

function scrollToHeading(item: OutlineItem) {
  if (!editor) return
  const text = item.text.trim()
  const root = editorRoot.value
  const candidates = root?.querySelectorAll('.toastui-editor-contents h1, .toastui-editor-contents h2, .toastui-editor-contents h3, .toastui-editor-contents h4, .toastui-editor-contents h5, .toastui-editor-contents h6')
  const target = Array.from(candidates ?? []).find((node) => node.textContent?.trim() === text)
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

async function uploadImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !article.value || !editor) return
  uploading.value = true
  const image = await uploadArticleImage(article.value, file)
  editor.exec('addImage', { imageUrl: image.public_url, altText: image.alt_text })
  content.value = editor.getMarkdown()
  uploading.value = false
  input.value = ''
}

function sanitizeAllowedHtml(html: string) {
  const documentFragment = new DOMParser().parseFromString(`<template>${html}</template>`, 'text/html')
  const template = documentFragment.querySelector('template')
  if (!template) return ''

  for (const element of Array.from(template.content.querySelectorAll('*'))) {
    const tagName = element.tagName.toLowerCase()
    if (!allowedHtmlTags.has(tagName)) {
      element.replaceWith(documentFragment.createTextNode(element.textContent ?? ''))
      continue
    }

    for (const attribute of Array.from(element.attributes)) {
      const attrName = attribute.name.toLowerCase()
      const attrValue = attribute.value.trim()
      const isUri = attrName === 'href' || attrName === 'src'
      const isSafeUri = !isUri || /^(https?:|data:image\/(?:png|jpe?g|gif|webp);base64,|\/)/i.test(attrValue)
      const isSafeStyle =
        attrName !== 'style' ||
        (/^[a-z-]+\s*:\s*[^;<>"]+;?(\s*[a-z-]+\s*:\s*[^;<>"]+;?)*$/i.test(attrValue) &&
          !/url\s*\(|expression\s*\(|behavior\s*:/i.test(attrValue))

      if (!allowedHtmlAttrs.has(attrName) || attrName.startsWith('on') || !isSafeUri || !isSafeStyle) {
        element.removeAttribute(attribute.name)
      }
    }
  }

  return template.innerHTML
}

watch([title, content], () => {
  if (!syncingFromEditor) content.value = editor?.getMarkdown() ?? content.value
  scheduleSave()
  scheduleSnapshot()
})
onMounted(load)
onBeforeUnmount(() => {
  window.clearTimeout(saveTimer)
  window.clearTimeout(snapshotTimer)
  editor?.destroy()
})
</script>

<template>
  <AppShell>
    <section class="editor-shell" :class="{ focused: focusMode, typewriter: typewriterMode, 'outline-closed': !outlineOpen }">
      <aside class="outline" aria-label="Document outline">
        <div class="outline-title">Outline</div>
        <button v-for="item in outline" :key="item.id" type="button" :style="{ paddingLeft: `${8 + (item.level - 1) * 12}px` }" @click="scrollToHeading(item)">
          {{ item.text }}
        </button>
        <p v-if="outline.length === 0">Headings will appear here.</p>
      </aside>

      <main class="writer">
        <header class="editor-header">
          <input v-model="title" aria-label="Article title" class="title" />
          <div class="meta">
            <span>{{ stats.wordCount }} words</span>
            <span>{{ stats.imageCount }} images</span>
            <span>{{ mode === 'wysiwyg' ? 'Write' : 'Markdown' }}</span>
            <span>{{ uploading ? 'Uploading image...' : status }}</span>
          </div>
        </header>

        <div class="toolbar">
          <button type="button" :class="{ active: mode === 'wysiwyg' }" data-tip="Write mode" title="Write mode" @click="switchMode('wysiwyg')">
            <Type :size="18" />
          </button>
          <button type="button" :class="{ active: mode === 'markdown' }" data-tip="Markdown source" title="Markdown source" @click="switchMode('markdown')">
            <Code2 :size="18" />
          </button>
          <button type="button" :class="{ active: outlineOpen }" data-tip="Outline" title="Outline" @click="outlineOpen = !outlineOpen">
            <ListTree :size="18" />
          </button>
          <button type="button" :class="{ active: focusMode }" data-tip="Focus mode" title="Focus mode" @click="focusMode = !focusMode">
            <Crosshair :size="18" />
          </button>
          <button type="button" :class="{ active: typewriterMode }" data-tip="Typewriter mode" title="Typewriter mode" @click="typewriterMode = !typewriterMode">
            <span class="typewriter-icon">T</span>
          </button>
          <label class="icon-button" data-tip="Upload image" title="Upload image">
            <ImagePlus :size="18" />
            <input type="file" accept="image/*" :disabled="uploading || !article" @change="uploadImage" />
          </label>
          <button type="button" data-tip="Save now" title="Save now" :disabled="!canSave" @click="persist"><Save :size="18" /></button>
          <button type="button" data-tip="Archive" title="Archive" :disabled="!article" @click="archiveCurrent"><Archive :size="18" /></button>
        </div>

        <div ref="editorRoot" class="typora-editor"></div>
      </main>
    </section>
  </AppShell>
</template>

<style scoped>
.editor-shell {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
  min-height: calc(100vh - 68px);
}

.editor-shell.outline-closed {
  grid-template-columns: minmax(0, 1fr);
}

.writer {
  min-width: 0;
}

.outline {
  position: sticky;
  top: 24px;
  max-height: calc(100vh - 48px);
  overflow: auto;
  border-right: 1px solid var(--border);
  color: var(--muted);
  padding: 6px 16px 10px 0;
}

.outline-closed .outline,
.focused .outline {
  display: none;
}

.outline-title {
  margin: 0 0 12px 8px;
  color: var(--text);
  font-size: 13px;
  font-weight: 750;
  text-transform: uppercase;
}

.outline button {
  display: block;
  width: 100%;
  overflow: hidden;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 14px;
  line-height: 1.35;
  padding: 7px 8px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.outline button:hover {
  background: var(--surface-alt);
  color: var(--text);
}

.outline p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.5;
  padding: 8px;
}

.editor-header {
  display: grid;
  gap: 10px;
  max-width: var(--reading-width);
  margin: 0 auto 12px;
}

.title {
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-size: clamp(36px, 6vw, 64px);
  font-weight: 750;
  line-height: 1.05;
  outline: none;
  padding: 8px 0;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--muted);
  font-size: 13px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-width: var(--reading-width);
  margin: 0 auto 14px;
}

.toolbar button,
.icon-button {
  position: relative;
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
}

.toolbar button::after,
.icon-button::after {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  z-index: 20;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--text);
  color: var(--surface);
  content: attr(data-tip);
  font-size: 12px;
  opacity: 0;
  padding: 5px 8px;
  pointer-events: none;
  transform: translate(-50%, 3px);
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
  white-space: nowrap;
}

.toolbar button:hover::after,
.icon-button:hover::after {
  opacity: 1;
  transform: translate(-50%, 0);
}

.toolbar .active {
  border-color: var(--accent);
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 9%, var(--surface));
}

.typewriter-icon {
  font-weight: 760;
}

.icon-button {
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  cursor: pointer;
}

.icon-button input {
  display: none;
}

.typora-editor {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.typora-editor :deep(.toastui-editor-defaultUI) {
  border: 0;
  background: var(--surface);
  color: var(--text);
}

.typora-editor :deep(.toastui-editor-toolbar) {
  border-bottom-color: var(--border);
  background: var(--surface-soft);
}

.typora-editor :deep(.toastui-editor-defaultUI-toolbar) {
  justify-content: center;
  min-height: 48px;
  border-bottom-color: var(--border);
}

.typora-editor :deep(.toastui-editor-toolbar-group) {
  display: flex;
  align-items: center;
}

.typora-editor :deep(.toastui-editor-toolbar-icons) {
  width: 32px;
  height: 32px;
}

.typora-editor :deep(.toastui-editor-toolbar-icons) {
  border-radius: 6px;
}

.typora-editor :deep(.toastui-editor-contents),
.typora-editor :deep(.ProseMirror),
.typora-editor :deep(.toastui-editor-md-container .toastui-editor) {
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
}

.typora-editor :deep(.toastui-editor-contents font),
.typora-editor :deep(.toastui-editor-contents span),
.typora-editor :deep(.toastui-editor-contents p),
.typora-editor :deep(.toastui-editor-contents div) {
  max-width: 100%;
}

.typora-editor :deep(.toastui-editor-contents) {
  max-width: var(--reading-width);
  margin: 0 auto;
  padding: 42px clamp(24px, 6vw, 64px);
}

.typora-editor :deep(.toastui-editor-contents h1),
.typora-editor :deep(.toastui-editor-contents h2),
.typora-editor :deep(.toastui-editor-contents h3) {
  letter-spacing: 0;
  line-height: 1.22;
}

.typora-editor :deep(.toastui-editor-contents img) {
  max-width: 100%;
  border-radius: 8px;
}

.typora-editor :deep(.toastui-editor-md-container) {
  background: var(--surface);
}

.focused {
  grid-template-columns: minmax(0, 1fr);
}

.focused .writer {
  max-width: calc(var(--reading-width) + 120px);
  margin: 0 auto;
  width: 100%;
}

.typewriter :deep(.toastui-editor-ww-container),
.typewriter :deep(.toastui-editor-md-container) {
  scroll-padding-top: 28vh;
}

@media (max-width: 1020px) {
  .editor-shell {
    grid-template-columns: 1fr;
  }

  .outline {
    display: none;
  }
}

@media (max-width: 760px) {
  .editor-shell {
    min-height: calc(100vh - 154px);
  }

  .editor-header,
  .toolbar {
    max-width: none;
  }

  .editor-header {
    gap: 8px;
    margin-bottom: 10px;
  }

  .title {
    font-size: clamp(32px, 9vw, 44px);
    line-height: 1.08;
  }

  .meta {
    gap: 8px 12px;
    font-size: 12px;
  }

  .toolbar {
    overflow-x: auto;
    flex-wrap: nowrap;
    gap: 6px;
    margin-bottom: 12px;
    padding-bottom: 4px;
  }

  .toolbar button,
  .icon-button {
    flex: 0 0 auto;
    width: 38px;
    height: 38px;
  }

  .toolbar button::after,
  .icon-button::after {
    display: none;
  }

  .typora-editor {
    border-radius: 7px;
    box-shadow: none;
  }

  .typora-editor :deep(.toastui-editor-contents) {
    padding: 22px 18px;
  }

  .typora-editor :deep(.toastui-editor-defaultUI-toolbar) {
    overflow-x: auto;
    justify-content: flex-start;
    min-height: 42px;
    padding: 4px 8px;
  }

  .typora-editor :deep(.toastui-editor-toolbar-icons) {
    width: 30px;
    height: 30px;
  }
}
</style>
