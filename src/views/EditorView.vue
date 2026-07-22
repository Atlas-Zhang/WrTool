<script setup lang="ts">
import DOMPurify from 'dompurify'
import { Archive, Eye, ImagePlus, Save, SplitSquareHorizontal } from 'lucide-vue-next'
import MarkdownIt from 'markdown-it'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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

type ViewMode = 'split' | 'preview'

const route = useRoute()
const router = useRouter()
const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
})

const article = ref<Article | null>(null)
const title = ref('')
const content = ref('')
const status = ref('Loading...')
const saving = ref(false)
const uploading = ref(false)
const viewMode = ref<ViewMode>('split')
let saveTimer: number | undefined
let snapshotTimer: number | undefined

const previewHtml = computed(() => DOMPurify.sanitize(markdown.render(content.value)))
const stats = computed(() => getContentStats(content.value))
const canSave = computed(() => Boolean(article.value && !saving.value))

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
  const imageMarkdown = `![${image.alt_text}](${image.public_url})`
  content.value = content.value ? `${content.value}\n\n${imageMarkdown}\n` : `${imageMarkdown}\n`
  uploading.value = false
  input.value = ''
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
    <section class="writer">
      <header class="editor-header">
        <input v-model="title" aria-label="Article title" class="title" />
        <div class="meta">
          <span>{{ stats.wordCount }} words</span>
          <span>{{ stats.imageCount }} images</span>
          <span>{{ status }}</span>
        </div>
      </header>

      <div class="toolbar">
        <button type="button" :class="{ active: viewMode === 'split' }" title="Split view" @click="viewMode = 'split'">
          <SplitSquareHorizontal :size="18" />
        </button>
        <button type="button" :class="{ active: viewMode === 'preview' }" title="Preview only" @click="viewMode = 'preview'">
          <Eye :size="18" />
        </button>
        <label class="icon-button" title="Upload image">
          <ImagePlus :size="18" />
          <input type="file" accept="image/*" :disabled="uploading || !article" @change="uploadImage" />
        </label>
        <button type="button" title="Save now" :disabled="!canSave" @click="persist"><Save :size="18" /></button>
        <button type="button" title="Archive" :disabled="!article" @click="archiveCurrent"><Archive :size="18" /></button>
      </div>

      <div class="workspace" :class="viewMode">
        <textarea
          v-if="viewMode === 'split'"
          v-model="content"
          aria-label="Markdown editor"
          class="markdown-input"
          spellcheck="true"
          placeholder="Write Markdown here..."
        />
        <article class="preview" v-html="previewHtml"></article>
      </div>
    </section>
  </AppShell>
</template>

<style scoped>
.writer {
  min-width: 0;
}

.editor-header {
  display: grid;
  gap: 10px;
  margin-bottom: 14px;
}

.title {
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-size: 34px;
  font-weight: 750;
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
  margin-bottom: 16px;
}

.toolbar button,
.icon-button {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
}

.toolbar .active {
  border-color: var(--accent);
  color: var(--accent);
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

.workspace {
  display: grid;
  min-height: 68vh;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
}

.workspace.preview {
  grid-template-columns: minmax(0, var(--reading-width));
  justify-content: center;
}

.markdown-input,
.preview {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
  padding: 24px;
}

.markdown-input {
  min-height: 68vh;
  resize: vertical;
  outline: none;
}

.preview {
  overflow-wrap: anywhere;
}

.preview :deep(h1),
.preview :deep(h2),
.preview :deep(h3) {
  line-height: 1.25;
}

.preview :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 8px;
}

.preview :deep(pre) {
  overflow-x: auto;
  border-radius: 8px;
  background: var(--surface-alt);
  padding: 14px;
}

@media (max-width: 980px) {
  .workspace,
  .workspace.preview {
    grid-template-columns: 1fr;
  }
}
</style>
