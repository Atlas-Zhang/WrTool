<script setup lang="ts">
import Placeholder from '@tiptap/extension-placeholder'
import StarterKit from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { Archive, Bold, Heading2, Italic, RotateCcw, Save } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { archiveArticle, getArticle, listVersions, rollbackToVersion, saveArticle } from '@/lib/articles'
import type { Article, ArticleVersion, Json } from '@/lib/types'

type VersionListItem = Omit<ArticleVersion, 'content'> & { content: unknown }

const route = useRoute()
const router = useRouter()
const article = ref<Article | null>(null)
const versions = ref<VersionListItem[]>([])
const title = ref('')
const status = ref('Loading...')
const saving = ref(false)
let saveTimer: number | undefined
let applyingRemoteContent = false

const editor = useEditor({
  extensions: [
    StarterKit,
    Placeholder.configure({
      placeholder: 'Start writing...',
    }),
  ],
  content: '',
  editorProps: {
    attributes: {
      class: 'editor-surface',
    },
  },
  onUpdate: () => scheduleSave(),
})

const canSave = computed(() => Boolean(article.value && editor.value))

async function load() {
  const id = String(route.params.id)
  const loaded = await getArticle(id)
  article.value = loaded
  title.value = loaded.title
  applyingRemoteContent = true
  editor.value?.commands.setContent(loaded.content as never)
  applyingRemoteContent = false
  versions.value = await loadVersionItems(id)
  status.value = 'Saved'
}

function scheduleSave() {
  if (applyingRemoteContent) return
  status.value = 'Draft changed'
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    void persist()
  }, 1200)
}

async function persist() {
  if (!article.value || !editor.value || saving.value) return
  saving.value = true
  status.value = 'Saving...'
  const current = article.value
  const saved = await saveArticle({
    id: current.id,
    title: title.value.trim() || 'Untitled',
    content: editor.value.getJSON() as unknown as Json,
  })
  article.value = saved
  title.value = saved.title
  versions.value = await loadVersionItems(saved.id)
  status.value = `Saved ${new Date().toLocaleTimeString()}`
  saving.value = false
}

async function archiveCurrent() {
  if (!article.value) return
  await persist()
  await archiveArticle(article.value.id)
  await router.push('/')
}

async function rollback(version: VersionListItem) {
  const rolledBack = await rollbackToVersion(version as ArticleVersion)
  article.value = rolledBack
  title.value = rolledBack.title
  applyingRemoteContent = true
  editor.value?.commands.setContent(rolledBack.content as never)
  applyingRemoteContent = false
  versions.value = await loadVersionItems(rolledBack.id)
  status.value = 'Rolled back'
}

async function loadVersionItems(articleId: string): Promise<VersionListItem[]> {
  return (await listVersions(articleId)) as VersionListItem[]
}

watch(title, scheduleSave)
onMounted(load)
onBeforeUnmount(() => window.clearTimeout(saveTimer))
</script>

<template>
  <AppShell>
    <div class="editor-page">
      <section class="writer">
        <header class="editor-toolbar">
          <input v-model="title" aria-label="Article title" class="title" />
          <div class="controls">
            <button type="button" title="Bold" @click="editor?.chain().focus().toggleBold().run()"><Bold :size="18" /></button>
            <button type="button" title="Italic" @click="editor?.chain().focus().toggleItalic().run()"><Italic :size="18" /></button>
            <button type="button" title="Heading" @click="editor?.chain().focus().toggleHeading({ level: 2 }).run()">
              <Heading2 :size="18" />
            </button>
            <button type="button" title="Save now" :disabled="!canSave || saving" @click="persist"><Save :size="18" /></button>
            <button type="button" title="Archive" :disabled="!article" @click="archiveCurrent"><Archive :size="18" /></button>
          </div>
        </header>
        <EditorContent :editor="editor" />
        <footer class="status">{{ status }}</footer>
      </section>

      <aside class="versions">
        <h2>Versions</h2>
        <p v-if="versions.length === 0">No saved versions yet.</p>
        <button v-for="version in versions" :key="version.id" type="button" class="version" @click="rollback(version)">
          <span>{{ version.title || 'Untitled' }}</span>
          <small>{{ new Date(version.created_at).toLocaleString() }}</small>
          <RotateCcw :size="16" />
        </button>
      </aside>
    </div>
  </AppShell>
</template>

<style scoped>
.editor-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 24px;
}

.writer,
.versions {
  min-width: 0;
}

.editor-toolbar {
  display: grid;
  gap: 14px;
  margin: 0 auto 16px;
  max-width: var(--reading-width);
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

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.controls button {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
}

:deep(.editor-surface) {
  min-height: 58vh;
  max-width: var(--reading-width);
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
  outline: none;
  padding: 28px;
}

:deep(.editor-surface p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  color: var(--muted);
  pointer-events: none;
}

.status {
  max-width: var(--reading-width);
  margin: 10px auto 0;
  color: var(--muted);
  font-size: 13px;
}

.versions {
  border-left: 1px solid var(--border);
  padding-left: 20px;
}

.versions h2 {
  margin: 0 0 12px;
  font-size: 20px;
}

.versions p {
  color: var(--muted);
}

.version {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 1fr) 20px;
  gap: 4px 10px;
  margin-bottom: 8px;
  padding: 10px;
  text-align: left;
}

.version span,
.version small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.version small {
  color: var(--muted);
}

.version svg {
  grid-row: span 2;
  align-self: center;
}

@media (max-width: 1000px) {
  .editor-page {
    grid-template-columns: 1fr;
  }

  .versions {
    border-left: 0;
    padding-left: 0;
  }
}
</style>
