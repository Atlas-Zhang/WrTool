<script setup lang="ts">
import DOMPurify from 'dompurify'
import { Archive, ArrowLeft, Camera, Code2, Crosshair, Images, ImagePlus, ListTree, Save } from 'lucide-vue-next'
import MarkdownIt from 'markdown-it'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import {
  archiveArticle,
  createDraftSnapshot,
  getArticle,
  getContentStats,
  linkImageToArticle,
  listGalleryImages,
  saveArticle,
  uploadArticleImage,
} from '@/lib/articles'
import type { Article, GalleryImage } from '@/lib/types'

interface OutlineItem {
  id: string
  level: number
  text: string
}

interface LocalDraft {
  articleId: string
  title: string
  content: string
  updatedAt: number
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
const deleted = ref(false)
const loadError = ref('')
const sourceMode = ref(false)
const outlineOpen = ref(false)
const focusMode = ref(false)
const typewriterMode = ref(false)
const galleryOpen = ref(false)
const galleryImages = ref<GalleryImage[]>([])
const sourceRef = ref<HTMLTextAreaElement | null>(null)
const lineRefs = new Map<number, HTMLTextAreaElement>()
const activeLine = ref(0)
let desiredColumn = 0
let saveTimer: number | undefined
let snapshotTimer: number | undefined
let remoteSaveQueued = false
let loadingDraft = true

const lines = computed(() => content.value.split('\n'))
const stats = computed(() => getContentStats(content.value))
const canSave = computed(() => Boolean(article.value && !saving.value))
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
const backTarget = computed(() => (article.value?.status === 'archived' ? '/archive' : '/'))

async function load() {
  try {
    const loaded = await getArticle(String(route.params.id))
    article.value = loaded
    deleted.value = Boolean(loaded.deleted_at)
    loadingDraft = false
    if (deleted.value) {
      status.value = 'Deleted'
      return
    }
    const localDraft = readLocalDraft(loaded.id)
    if (localDraft && localDraft.updatedAt > new Date(loaded.updated_at).getTime()) {
      title.value = localDraft.title
      content.value = localDraft.content
      status.value = 'Recovered local draft'
    } else {
      title.value = loaded.title
      content.value = loaded.content
      writeLocalDraft(loaded.id)
      status.value = 'Saved'
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : 'Failed to load article'
  }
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
  if (!article.value || saving.value || deleted.value) return
  saving.value = true
  status.value = 'Saving...'
  const articleId = article.value.id
  const draftTitle = title.value.trim() || 'Untitled'
  const draftContent = content.value
  const draftUpdatedAt = Date.now()
  writeLocalDraft(articleId, draftUpdatedAt)
  const saved = await saveArticle({
    id: articleId,
    title: draftTitle,
    content: draftContent,
  })
  article.value = saved
  const latestDraft = readLocalDraft(articleId)
  const changedDuringSave =
    latestDraft && latestDraft.updatedAt > draftUpdatedAt && (latestDraft.title !== draftTitle || latestDraft.content !== draftContent)
  status.value = changedDuringSave ? 'Draft changed' : `Saved ${new Date().toLocaleTimeString()}`
  saving.value = false
  if (changedDuringSave || remoteSaveQueued) {
    remoteSaveQueued = false
    scheduleSave()
  }
}

async function snapshot() {
  if (!article.value || deleted.value) return
  await persist()
  if (!article.value || deleted.value) return
  await createDraftSnapshot(article.value)
}

async function archiveCurrent() {
  if (!article.value || deleted.value) return
  await persist()
  if (!article.value || deleted.value) return
  await archiveArticle(article.value.id)
  await router.push('/')
}

async function uploadImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  await uploadImageFile(file)
  input.value = ''
}

async function uploadImageFile(file: File) {
  if (!article.value) return
  uploading.value = true
  const image = await uploadArticleImage(article.value, file)
  await insertImageMarkdown(image.alt_text, image.public_url)
  uploading.value = false
}

async function handlePaste(event: ClipboardEvent) {
  const imageFile = [...(event.clipboardData?.files ?? [])].find((file) => file.type.startsWith('image/'))
  if (!imageFile) return
  event.preventDefault()
  await uploadImageFile(imageFile)
}

async function openGallery() {
  galleryOpen.value = true
  galleryImages.value = await listGalleryImages()
}

async function insertGalleryImage(image: GalleryImage) {
  if (!article.value) return
  uploading.value = true
  await linkImageToArticle(image.id, article.value.id)
  await insertImageMarkdown(image.alt_text, image.public_url)
  galleryOpen.value = false
  uploading.value = false
}

async function insertImageMarkdown(altText: string, publicUrl: string) {
  const snippet = `![${altText}](${publicUrl})`
  if (sourceMode.value) {
    const textarea = sourceRef.value
    if (!textarea) {
      content.value = `${content.value}\n${snippet}`.trim()
      return
    }
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    content.value = `${content.value.slice(0, start)}${snippet}${content.value.slice(end)}`
    await nextTick()
    textarea.focus()
    textarea.setSelectionRange(start + snippet.length, start + snippet.length)
    return
  }

  await insertLine(activeLine.value, snippet)
}

function renderedLineHtml(line: string) {
  if (!line.trim()) return '<p><br></p>'
  return DOMPurify.sanitize(markdown.render(line), {
    ADD_TAGS: ['font'],
    ADD_ATTR: ['class', 'style', 'target', 'color', 'face', 'align', 'width', 'height'],
    ALLOW_DATA_ATTR: false,
  })
}

function setLineRef(index: number, element: HTMLTextAreaElement | null) {
  if (element) {
    lineRefs.set(index, element)
    resizeLine(element)
  } else {
    lineRefs.delete(index)
  }
}

async function activateLine(index: number, column?: number) {
  sourceMode.value = false
  activeLine.value = Math.min(Math.max(index, 0), Math.max(lines.value.length - 1, 0))
  await nextTick()
  const line = lineRefs.get(activeLine.value)
  line?.focus()
  resizeLine(line)
  const end = line?.value.length ?? 0
  const cursor = Math.min(column ?? end, end)
  line?.setSelectionRange(cursor, cursor)
}

function updateLine(index: number, value: string) {
  const next = [...lines.value]
  next[index] = value
  content.value = next.join('\n')
  void nextTick(() => resizeLine(lineRefs.get(index)))
}

async function insertLine(index: number, value: string) {
  const next = [...lines.value]
  const target = Math.min(Math.max(index + 1, 0), next.length)
  next.splice(target, 0, value)
  content.value = next.join('\n')
  await activateLine(target)
}

async function handleLineKeydown(event: KeyboardEvent, index: number) {
  const textarea = event.currentTarget as HTMLTextAreaElement

  if (event.key === 'ArrowUp') {
    const boundaries = caretLineBoundaries(textarea, textarea.selectionStart)
    if (boundaries.lineAbove) return
    event.preventDefault()
    desiredColumn = textarea.selectionStart
    await activateLine(index - 1, desiredColumn)
    return
  }

  if (event.key === 'ArrowDown') {
    const boundaries = caretLineBoundaries(textarea, textarea.selectionStart)
    if (boundaries.lineBelow) return
    event.preventDefault()
    desiredColumn = textarea.selectionStart
    await activateLine(index + 1, desiredColumn)
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    const start = textarea.selectionStart
    const next = [...lines.value]
    const value = next[index] ?? ''
    next[index] = value.slice(0, start)
    const nextLine = value.slice(start)
    next.splice(index + 1, 0, nextLine)
    content.value = next.join('\n')
    await activateLine(index + 1)
    return
  }

  if (event.key === 'Backspace' && (lines.value[index] ?? '') === '' && index > 0) {
    event.preventDefault()
    const next = [...lines.value]
    next.splice(index, 1)
    content.value = next.join('\n')
    await activateLine(index - 1)
  }
}

function resizeLine(textarea?: HTMLTextAreaElement | null) {
  if (!textarea) return
  textarea.style.height = 'auto'
  textarea.style.height = `${textarea.scrollHeight}px`
}

function caretLineBoundaries(textarea: HTMLTextAreaElement, position: number) {
  const styles = window.getComputedStyle(textarea)
  const mirror = document.createElement('div')
  mirror.setAttribute('aria-hidden', 'true')
  mirror.style.cssText = [
    'position:absolute',
    'visibility:hidden',
    'top:0',
    'left:-9999px',
    'white-space:pre-wrap',
    'box-sizing:border-box',
    `width:${textarea.clientWidth}px`,
    `font-family:${styles.fontFamily}`,
    `font-size:${styles.fontSize}`,
    `font-weight:${styles.fontWeight}`,
    `letter-spacing:${styles.letterSpacing}`,
    `line-height:${styles.lineHeight}`,
    `padding-top:${styles.paddingTop}`,
    `padding-right:${styles.paddingRight}`,
    `padding-bottom:${styles.paddingBottom}`,
    `padding-left:${styles.paddingLeft}`,
  ].join(';')

  const before = document.createElement('span')
  before.textContent = textarea.value.slice(0, position)
  const marker = document.createElement('span')
  marker.textContent = '\u200b'
  const after = document.createElement('span')
  after.textContent = textarea.value.slice(position)
  mirror.append(before, marker, after)
  document.body.appendChild(mirror)
  const beforeRect = before.getBoundingClientRect()
  const markerRect = marker.getBoundingClientRect()
  const afterRect = after.getBoundingClientRect()
  document.body.removeChild(mirror)

  const lineHeight = markerRect.height || 1
  return {
    lineAbove: beforeRect.height > lineHeight * 1.5,
    lineBelow: afterRect.height > lineHeight * 1.5,
  }
}

async function enableSourceMode() {
  sourceMode.value = !sourceMode.value
  await nextTick()
  if (sourceMode.value) sourceRef.value?.focus()
}

function scrollToHeading(item: OutlineItem) {
  const index = lines.value.findIndex((line) => line.includes(item.text))
  if (index >= 0) void activateLine(index)
}

watch([title, content], () => {
  if (loadingDraft || !article.value || deleted.value) return
  writeLocalDraft(article.value.id)
  if (saving.value) {
    remoteSaveQueued = true
    status.value = 'Draft changed'
    return
  }
  scheduleSave()
  scheduleSnapshot()
})
onMounted(load)
onBeforeUnmount(() => {
  window.clearTimeout(saveTimer)
  window.clearTimeout(snapshotTimer)
  if (article.value && !deleted.value) writeLocalDraft(article.value.id)
})

function draftKey(articleId: string) {
  return `wrtool:draft:${articleId}`
}

function readLocalDraft(articleId: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(articleId))
    if (!raw) return null
    const draft = JSON.parse(raw) as LocalDraft
    return draft.articleId === articleId ? draft : null
  } catch {
    return null
  }
}

function writeLocalDraft(articleId: string, updatedAt = Date.now()) {
  const draft: LocalDraft = {
    articleId,
    title: title.value,
    content: content.value,
    updatedAt,
  }
  localStorage.setItem(draftKey(articleId), JSON.stringify(draft))
}
</script>

<template>
  <AppShell>
    <section v-if="loadError" class="deleted-state">
      <h1>Could not load article</h1>
      <p>{{ loadError }}</p>
      <RouterLink to="/">Back to drafts</RouterLink>
    </section>
    <section v-else-if="deleted" class="deleted-state">
      <h1>This draft was deleted</h1>
      <p>It was moved to the trash. You can restore it there or remove it permanently.</p>
      <div class="deleted-actions">
        <RouterLink to="/trash">Open Trash</RouterLink>
        <RouterLink to="/">Back to drafts</RouterLink>
      </div>
    </section>
    <section v-else class="editor-shell" :class="{ focused: focusMode, typewriter: typewriterMode, 'outline-open': outlineOpen }">
      <aside class="outline" aria-label="Document outline">
        <div class="outline-title">Outline</div>
        <button v-for="item in outline" :key="item.id" type="button" :style="{ paddingLeft: `${8 + (item.level - 1) * 12}px` }" @click="scrollToHeading(item)">
          {{ item.text }}
        </button>
        <p v-if="outline.length === 0">Headings will appear here.</p>
      </aside>

      <main class="writer">
        <RouterLink class="back-link" :to="backTarget">
          <ArrowLeft :size="17" />
          Back
        </RouterLink>
        <header class="editor-header">
          <input v-model="title" aria-label="Article title" class="title" />
          <div class="meta">
            <span>{{ stats.wordCount }} words</span>
            <span>{{ stats.imageCount }} images</span>
            <span>{{ sourceMode ? 'Source' : 'Live Markdown' }}</span>
            <span>{{ uploading ? 'Uploading image...' : status }}</span>
          </div>
        </header>

        <div class="toolbar" aria-label="Editor toolbar">
          <button type="button" :class="{ active: sourceMode }" data-tip="Source mode" title="Source mode" @click="enableSourceMode">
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
          <label class="icon-button" data-tip="Camera" title="Camera">
            <Camera :size="18" />
            <input type="file" accept="image/*" capture="environment" :disabled="uploading || !article" @change="uploadImage" />
          </label>
          <button type="button" data-tip="Choose from gallery" title="Choose from gallery" :disabled="uploading || !article" @click="openGallery">
            <Images :size="18" />
          </button>
          <button type="button" data-tip="Save now" title="Save now" :disabled="!canSave" @click="persist"><Save :size="18" /></button>
          <button type="button" data-tip="Archive" title="Archive" :disabled="!article" @click="archiveCurrent"><Archive :size="18" /></button>
        </div>

        <div class="editor-card markdown-scope">
          <textarea
            v-if="sourceMode"
            ref="sourceRef"
            v-model="content"
            aria-label="Markdown source editor"
            class="source-editor"
            spellcheck="true"
            @paste="handlePaste"
          />
          <div v-else class="live-editor" aria-label="Live Markdown editor">
            <div v-for="(line, index) in lines" :key="index" class="line">
              <textarea
                v-if="activeLine === index"
                :ref="(element) => setLineRef(index, element as HTMLTextAreaElement | null)"
                :value="line"
                class="line-source"
                rows="1"
                spellcheck="true"
                @input="updateLine(index, ($event.target as HTMLTextAreaElement).value)"
                @keydown="handleLineKeydown($event, index)"
                @paste="handlePaste"
              />
              <div v-else class="line-preview" @click="activateLine(index)" v-html="renderedLineHtml(line)"></div>
            </div>
          </div>
        </div>
      </main>
    </section>

    <div v-if="galleryOpen" class="gallery-modal" @click.self="galleryOpen = false">
      <article>
        <header>
          <h2>Choose image</h2>
          <button type="button" @click="galleryOpen = false">Close</button>
        </header>
        <div class="gallery-grid">
          <button v-for="image in galleryImages" :key="image.id" type="button" @click="insertGalleryImage(image)">
            <img :src="image.public_url" :alt="image.alt_text" loading="lazy" />
            <span>{{ new Date(image.created_at).toLocaleDateString() }}</span>
          </button>
        </div>
        <p v-if="!galleryImages.length">No images yet.</p>
      </article>
    </div>
  </AppShell>
</template>

<style scoped>
.deleted-state {
  max-width: var(--reading-width);
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow);
  padding: 40px;
}

.deleted-state h1 {
  margin: 0 0 8px;
  font-size: 24px;
}

.deleted-state p {
  margin: 0 0 18px;
  color: var(--muted);
}

.deleted-state a {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  padding: 0 14px;
  text-decoration: none;
}

.deleted-state a:hover {
  border-color: color-mix(in srgb, var(--accent) 38%, var(--border));
  color: var(--accent);
}

.deleted-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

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

.back-link {
  display: inline-flex;
  max-width: var(--reading-width);
  align-items: center;
  gap: 6px;
  margin: 0 auto 12px;
  color: var(--muted);
  font-size: 14px;
  text-decoration: none;
}

.writer > .back-link {
  display: flex;
}

.back-link:hover {
  color: var(--accent);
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
  min-height: 68vh;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.source-editor,
.live-editor {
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

.source-editor {
  display: block;
  resize: vertical;
}

.line {
  min-height: 1.75em;
}

.line-source {
  display: block;
  width: 100%;
  min-height: 1.75em;
  overflow: hidden;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  line-height: inherit;
  outline: 0;
  padding: 0;
  resize: none;
}

.line-preview {
  min-height: 1.75em;
  cursor: text;
  overflow-wrap: anywhere;
}

.line-preview :deep(*) {
  margin-top: 0;
  margin-bottom: 0;
}

.line-preview :deep(h1),
.line-preview :deep(h2),
.line-preview :deep(h3) {
  letter-spacing: 0;
  line-height: 1.22;
}

.line-preview :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin: 10px 0;
}

.line-preview :deep(pre) {
  overflow-x: auto;
  border-radius: 8px;
  background: var(--surface-alt);
  padding: 14px;
}

.line-preview :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.line-preview :deep(th),
.line-preview :deep(td) {
  border: 1px solid var(--border);
  padding: 8px 10px;
}

.gallery-modal {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 42%);
  padding: 24px;
}

.gallery-modal article {
  width: min(920px, 100%);
  max-height: min(760px, 88vh);
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 18px;
}

.gallery-modal header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.gallery-modal h2,
.gallery-modal p {
  margin: 0;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: 10px;
}

.gallery-grid button {
  overflow: hidden;
  border-radius: 8px;
  padding: 0;
  text-align: left;
}

.gallery-grid img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}

.gallery-grid span {
  display: block;
  color: var(--muted);
  font-size: 12px;
  padding: 7px 8px;
}

.typewriter .source-editor,
.typewriter .live-editor {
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

  .source-editor,
  .live-editor {
    min-height: 64vh;
    padding: 24px 18px;
  }
}
</style>
