<script setup lang="ts">
import Editor from '@toast-ui/editor'
import '@toast-ui/editor/dist/toastui-editor.css'
import '@toast-ui/editor/dist/theme/toastui-editor-dark.css'
import { Archive, Code2, ImagePlus, Save, Type } from 'lucide-vue-next'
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

const route = useRoute()
const router = useRouter()
const article = ref<Article | null>(null)
const title = ref('')
const content = ref('')
const status = ref('Loading...')
const saving = ref(false)
const uploading = ref(false)
const mode = ref<EditorMode>('wysiwyg')
const editorRoot = ref<HTMLElement | null>(null)
let editor: Editor | null = null
let saveTimer: number | undefined
let snapshotTimer: number | undefined
let syncingFromEditor = false

const stats = computed(() => getContentStats(content.value))
const canSave = computed(() => Boolean(article.value && !saving.value))
const editorTheme = computed(() => (document.documentElement.style.getPropertyValue('--bg').trim() === '#171817' ? 'dark' : 'default'))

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

async function uploadImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !article.value || !editor) return
  uploading.value = true
  const image = await uploadArticleImage(article.value, file)
  editor.insertText(`![${image.alt_text}](${image.public_url})`)
  uploading.value = false
  input.value = ''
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
    <section class="writer">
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
        <button type="button" :class="{ active: mode === 'wysiwyg' }" title="Write mode" @click="switchMode('wysiwyg')">
          <Type :size="18" />
        </button>
        <button type="button" :class="{ active: mode === 'markdown' }" title="Markdown source" @click="switchMode('markdown')">
          <Code2 :size="18" />
        </button>
        <label class="icon-button" title="Upload image">
          <ImagePlus :size="18" />
          <input type="file" accept="image/*" :disabled="uploading || !article" @change="uploadImage" />
        </label>
        <button type="button" title="Save now" :disabled="!canSave" @click="persist"><Save :size="18" /></button>
        <button type="button" title="Archive" :disabled="!article" @click="archiveCurrent"><Archive :size="18" /></button>
      </div>

      <div ref="editorRoot" class="typora-editor"></div>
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

.typora-editor {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.typora-editor :deep(.toastui-editor-defaultUI) {
  border: 0;
  background: var(--surface);
  color: var(--text);
}

.typora-editor :deep(.toastui-editor-toolbar) {
  border-bottom-color: var(--border);
  background: var(--surface);
}

.typora-editor :deep(.toastui-editor-contents),
.typora-editor :deep(.ProseMirror),
.typora-editor :deep(.toastui-editor-md-container .toastui-editor) {
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
}

.typora-editor :deep(.toastui-editor-contents) {
  max-width: var(--reading-width);
  margin: 0 auto;
  padding: 28px 36px;
}

.typora-editor :deep(.toastui-editor-contents img) {
  max-width: 100%;
  border-radius: 8px;
}

.typora-editor :deep(.toastui-editor-md-container) {
  background: var(--surface);
}

@media (max-width: 760px) {
  .typora-editor :deep(.toastui-editor-contents) {
    padding: 18px;
  }
}
</style>
