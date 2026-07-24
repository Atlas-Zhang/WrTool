<script setup lang="ts">
import DOMPurify from 'dompurify'
import { Archive, Code2, Crosshair, Eye, ImagePlus, ListTree, Save } from 'lucide-vue-next'
import MarkdownIt from 'markdown-it'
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

type EditorMode = 'source' | 'preview'

interface OutlineItem {
  id: string
  level: number
  text: string
}

const route = useRoute()
const router = useRouter()
const markdown = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
})

const article = ref<Article | null>(null)
const title = ref('')
const content = ref('')
const status = ref('Loading...')
const saving = ref(false)
const uploading = ref(false)
const mode = ref<EditorMode>('source')
const outlineOpen = ref(false)
const focusMode = ref(false)
const typewriterMode = ref(false)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
let saveTimer: number | undefined
let snapshotTimer: number | undefined

const stats = computed(() => getContentStats(content.value))
const canSave = computed(() => Boolean(article.value && !saving.value))
const previewHtml = computed(() =>
  DOMPurify.sanitize(markdown.render(content.value), {
    ADD_TAGS: ['font'],
    ADD_ATTR: ['class', 'style', 'target', 'color', 'face', 'align', 'width', 'height'],
    ALLOW_DATA_ATTR: false,
  }),
)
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
  status.value = 'Saved'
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
    content: content.value,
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

async function uploadImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !article.value) return

  uploading.value = true
  const image = await uploadArticleImage(article.value, file)
  insertMarkdown(`![${image.alt_text}](${image.public_url})`)
  uploading.value = false
  input.value = ''
}

async function insertMarkdown(markdownText: string) {
  const textarea = textareaRef.value
  const start = textarea?.selectionStart ?? content.value.length
  const end = textarea?.selectionEnd ?? start
  const prefix = content.value.slice(0, start)
  const suffix = content.value.slice(end)
  const needsLeadingBreak = prefix.length > 0 && !prefix.endsWith('\n\n')
  const needsTrailingBreak = suffix.length > 0 && !suffix.startsWith('\n\n')
  const insertion = `${needsLeadingBreak ? '\n\n' : ''}${markdownText}${needsTrailingBreak ? '\n\n' : ''}`
  content.value = `${prefix}${insertion}${suffix}`
  mode.value = 'source'
  await nextTick()
  textareaRef.value?.focus()
  const cursor = start + insertion.length
  textareaRef.value?.setSelectionRange(cursor, cursor)
}

function scrollToHeading(item: OutlineItem) {
  if (mode.value !== 'preview') {
    const index = content.value.indexOf(item.text)
    if (index >= 0) {
      textareaRef.value?.focus()
      textareaRef.value?.setSelectionRange(index, index + item.text.length)
    }
    return
  }

  const headings = document.querySelectorAll('.markdown-preview h1, .markdown-preview h2, .markdown-preview h3, .markdown-preview h4, .markdown-preview h5, .markdown-preview h6')
  const target = Array.from(headings).find((node) => node.textContent?.trim() === item.text)
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

watch([title, content], () => {
  scheduleSave()
  scheduleSnapshot()
})
onMounted(load)
onBeforeUnmount(() => {
  window.clearTimeout(saveTimer)
  window.clearTimeout(snapshotTimer)
})
</script>

<template>
  <AppShell>
    <section class="editor-shell" :class="{ focused: focusMode, typewriter: typewriterMode, 'outline-open': outlineOpen }">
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
            <span>{{ mode === 'source' ? 'Markdown' : 'Preview' }}</span>
            <span>{{ uploading ? 'Uploading image...' : status }}</span>
          </div>
        </header>

        <div class="toolbar" aria-label="Editor toolbar">
          <button type="button" :class="{ active: mode === 'source' }" data-tip="Markdown source" title="Markdown source" @click="mode = 'source'">
            <Code2 :size="18" />
          </button>
          <button type="button" :class="{ active: mode === 'preview' }" data-tip="Preview" title="Preview" @click="mode = 'preview'">
            <Eye :size="18" />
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

        <div class="editor-card">
          <textarea
            v-if="mode === 'source'"
            ref="textareaRef"
            v-model="content"
            aria-label="Markdown source editor"
            class="markdown-source"
            spellcheck="true"
            placeholder="Write Markdown here..."
          />
          <article v-else class="markdown-preview" v-html="previewHtml"></article>
        </div>
      </main>
    </section>
  </AppShell>
</template>

<style scoped>
.editor-shell {
  display: grid;
  min-height: calc(100vh - 68px);
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
}

.editor-shell.outline-open {
  grid-template-columns: 220px minmax(0, 1fr);
}

.writer {
  min-width: 0;
}

.outline {
  display: none;
  position: sticky;
  top: 24px;
  max-height: calc(100vh - 48px);
  overflow: auto;
  border-right: 1px solid var(--border);
  color: var(--muted);
  padding: 6px 16px 10px 0;
}

.outline-open .outline {
  display: block;
}

.focused {
  grid-template-columns: minmax(0, 1fr);
}

.focused .outline {
  display: none;
}

.focused .writer {
  width: 100%;
  max-width: calc(var(--reading-width) + 120px);
  margin: 0 auto;
}

.outline-title {
  margin: 0 0 12px 8px;
  color: var(--text);
  font-size: 12px;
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
  max-width: var(--reading-width);
  gap: 8px;
  margin: 0 auto 10px;
}

.title {
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-size: clamp(28px, 4.5vw, 46px);
  font-weight: 740;
  line-height: 1.1;
  outline: none;
  padding: 2px 0 10px;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  color: var(--muted);
  font-size: 13px;
}

.toolbar {
  display: flex;
  max-width: var(--reading-width);
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 auto 12px;
}

.toolbar button,
.icon-button {
  position: relative;
  display: grid;
  width: 38px;
  height: 38px;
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
  background: color-mix(in srgb, var(--accent) 9%, var(--surface));
  color: var(--accent);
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

.editor-card {
  max-width: var(--reading-width);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.markdown-source,
.markdown-preview {
  min-height: 68vh;
  width: 100%;
  border: 0;
  background: var(--surface);
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.75;
  outline: none;
  padding: 36px clamp(24px, 6vw, 64px);
}

.markdown-source {
  display: block;
  resize: vertical;
}

.markdown-preview {
  overflow-wrap: anywhere;
}

.markdown-preview :deep(h1),
.markdown-preview :deep(h2),
.markdown-preview :deep(h3) {
  letter-spacing: 0;
  line-height: 1.22;
}

.markdown-preview :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 8px;
}

.markdown-preview :deep(pre) {
  overflow-x: auto;
  border-radius: 8px;
  background: var(--surface-alt);
  padding: 14px;
}

.markdown-preview :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.markdown-preview :deep(th),
.markdown-preview :deep(td) {
  border: 1px solid var(--border);
  padding: 8px 10px;
}

.typewriter .markdown-source,
.typewriter .markdown-preview {
  padding-top: 24vh;
}

@media (max-width: 1020px) {
  .editor-shell,
  .editor-shell.outline-open {
    grid-template-columns: 1fr;
  }

  .outline,
  .outline-open .outline {
    display: none;
  }
}

@media (max-width: 760px) {
  .editor-shell {
    min-height: calc(100vh - 154px);
  }

  .editor-header,
  .toolbar,
  .editor-card {
    max-width: none;
  }

  .title {
    font-size: clamp(28px, 7.5vw, 38px);
  }

  .toolbar {
    overflow-x: auto;
    flex-wrap: nowrap;
    gap: 6px;
    padding-bottom: 4px;
  }

  .toolbar button,
  .icon-button {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
  }

  .toolbar button::after,
  .icon-button::after {
    display: none;
  }

  .editor-card {
    border-radius: 7px;
    box-shadow: none;
  }

  .markdown-source,
  .markdown-preview {
    min-height: 64vh;
    padding: 24px 18px;
  }
}
</style>
