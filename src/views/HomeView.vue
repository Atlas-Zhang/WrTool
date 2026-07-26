<script setup lang="ts">
import { ChevronRight, Edit3, FileText, Folder, FolderPlus, Plus, Search, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { createArticle, createFolder, deleteDraftArticle, listArticles, listFolders, moveArticleToFolder } from '@/lib/articles'
import { user } from '@/lib/auth'
import type { Article, DraftFolder } from '@/lib/types'

interface FolderRow {
  folder: DraftFolder
  depth: number
}

const router = useRouter()
const articles = ref<Article[]>([])
const folders = ref<DraftFolder[]>([])
const loading = ref(true)
const creating = ref(false)
const folderName = ref('')
const deletingId = ref('')
const selectedFolder = ref<string | null>(null)
const query = ref('')
const expanded = ref<Set<string>>(new Set())

const currentFolder = computed(() => folders.value.find((folder) => folder.id === selectedFolder.value) ?? null)
const currentFolderName = computed(() => currentFolder.value?.name ?? 'All drafts')
const visibleArticles = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return articles.value.filter((article) => {
    const inFolder = selectedFolder.value ? article.folder_id === selectedFolder.value : true
    const matches = !needle || `${article.title} ${article.content}`.toLowerCase().includes(needle)
    return inFolder && matches
  })
})
const folderRows = computed(() => flattenFolders(null, 0))

async function load() {
  loading.value = true
  ;[articles.value, folders.value] = await Promise.all([listArticles('draft'), listFolders()])
  expanded.value = new Set([...expanded.value, ...folders.value.filter((folder) => !folder.parent_id).map((folder) => folder.id)])
  loading.value = false
}

async function createNew() {
  if (!user.value) return
  creating.value = true
  const article = await createArticle(user.value.id, selectedFolder.value)
  creating.value = false
  await router.push(`/articles/${article.id}`)
}

async function addFolder() {
  if (!user.value) return
  const folder = await createFolder(user.value.id, folderName.value || 'Untitled folder', selectedFolder.value)
  folderName.value = ''
  selectedFolder.value = folder.id
  expanded.value.add(folder.id)
  if (folder.parent_id) expanded.value.add(folder.parent_id)
  await load()
}

async function move(article: Article, folderId: string | null) {
  await moveArticleToFolder(article.id, folderId)
  await load()
}

async function remove(article: Article) {
  if (deletingId.value) return
  const confirmed = window.confirm(`Delete draft "${article.title || 'Untitled'}"?`)
  if (!confirmed) return
  deletingId.value = article.id
  await deleteDraftArticle(article.id)
  deletingId.value = ''
  await load()
}

function flattenFolders(parentId: string | null, depth: number): FolderRow[] {
  return folders.value
    .filter((folder) => folder.parent_id === parentId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((folder) => {
      const row = { folder, depth }
      return expanded.value.has(folder.id) ? [row, ...flattenFolders(folder.id, depth + 1)] : [row]
    })
}

function folderArticleCount(folderId: string) {
  return articles.value.filter((article) => article.folder_id === folderId).length
}

function hasChildren(folderId: string) {
  return folders.value.some((folder) => folder.parent_id === folderId)
}

function toggleFolder(folderId: string) {
  const next = new Set(expanded.value)
  if (next.has(folderId)) next.delete(folderId)
  else next.add(folderId)
  expanded.value = next
}

function dragArticle(event: DragEvent, article: Article) {
  event.dataTransfer?.setData('text/plain', article.id)
  event.dataTransfer?.setData('application/x-wrtool-article', article.id)
}

async function dropArticle(event: DragEvent, folderId: string | null) {
  const articleId = event.dataTransfer?.getData('application/x-wrtool-article') || event.dataTransfer?.getData('text/plain')
  const article = articles.value.find((item) => item.id === articleId)
  if (!article) return
  await move(article, folderId)
}

onMounted(load)
</script>

<template>
  <AppShell>
    <section class="page">
      <aside class="explorer">
        <header>
          <div>
            <h2>Files</h2>
            <p>{{ currentFolderName }}</p>
          </div>
          <button type="button" title="New folder in current folder" @click="addFolder">
            <FolderPlus :size="17" />
          </button>
        </header>
        <label class="search">
          <Search :size="16" />
          <input v-model="query" placeholder="Search drafts" />
        </label>
        <form class="new-folder" @submit.prevent="addFolder">
          <input v-model="folderName" placeholder="New folder" />
          <button type="submit" title="Create folder"><Plus :size="16" /></button>
        </form>
        <nav class="tree" aria-label="Draft folders">
          <button
            type="button"
            class="tree-row"
            :class="{ active: selectedFolder === null }"
            @click="selectedFolder = null"
            @dragover.prevent
            @drop.prevent="dropArticle($event, null)"
          >
            <FileText :size="17" />
            <span>All drafts</span>
            <small>{{ articles.length }}</small>
          </button>
          <button
            v-for="row in folderRows"
            :key="row.folder.id"
            type="button"
            class="tree-row"
            :class="{ active: selectedFolder === row.folder.id }"
            :style="{ paddingLeft: `${10 + row.depth * 18}px` }"
            @click="selectedFolder = row.folder.id"
            @dragover.prevent
            @drop.prevent="dropArticle($event, row.folder.id)"
          >
            <ChevronRight
              v-if="hasChildren(row.folder.id)"
              :size="15"
              class="chevron"
              :class="{ open: expanded.has(row.folder.id) }"
              @click.stop="toggleFolder(row.folder.id)"
            />
            <span v-else class="chevron-space"></span>
            <Folder :size="17" />
            <span>{{ row.folder.name }}</span>
            <small>{{ folderArticleCount(row.folder.id) }}</small>
          </button>
        </nav>
      </aside>

      <main class="content-panel">
        <header class="toolbar">
          <div>
            <h1>{{ currentFolderName }}</h1>
            <p>{{ visibleArticles.length }} drafts shown · {{ articles.length }} total</p>
          </div>
          <button type="button" :disabled="creating" @click="createNew"><Plus :size="18" />New draft</button>
        </header>

        <section v-if="loading" class="empty">Loading articles...</section>
        <section v-else-if="articles.length === 0" class="empty">No drafts yet.</section>
        <section v-else class="list">
          <article v-for="article in visibleArticles" :key="article.id" class="row" draggable="true" @dragstart="dragArticle($event, article)">
            <RouterLink :to="`/articles/${article.id}`">
              <h2>{{ article.title || 'Untitled' }}</h2>
              <p>Updated {{ new Date(article.updated_at).toLocaleString() }}</p>
            </RouterLink>
            <div class="row-actions">
              <RouterLink class="icon-link" :to="`/articles/${article.id}`" title="Edit"><Edit3 :size="18" /></RouterLink>
              <button type="button" title="Delete draft" :disabled="deletingId === article.id" @click.stop="remove(article)"><Trash2 :size="18" /></button>
            </div>
          </article>
          <section v-if="visibleArticles.length === 0" class="empty">No drafts in this folder.</section>
        </section>
      </main>
    </section>
  </AppShell>
</template>

<style scoped>
.page {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 22px;
}

.explorer,
.row,
.empty {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.explorer {
  position: sticky;
  top: 24px;
  align-self: start;
  padding: 14px;
}

.explorer header,
.toolbar,
.row,
.row-actions,
.tree-row {
  display: flex;
  align-items: center;
}

.explorer header,
.toolbar {
  justify-content: space-between;
  gap: 16px;
}

h1,
h2,
p {
  margin: 0;
}

h1 {
  font-size: clamp(32px, 5vw, 54px);
  line-height: 1;
}

.explorer h2 {
  font-size: 18px;
}

.explorer header p {
  margin-top: 2px;
  font-size: 12px;
}

p,
small {
  color: var(--muted);
}

.search,
.new-folder {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-soft);
  padding: 9px 10px;
}

.search input,
.new-folder input {
  min-width: 0;
  width: 100%;
  border: 0;
  background: transparent;
  color: var(--text);
  outline: 0;
}

.new-folder button {
  display: grid;
  width: 28px;
  height: 28px;
  min-height: 28px;
  flex: 0 0 auto;
  place-items: center;
  padding: 0;
}

.tree {
  display: grid;
  gap: 3px;
  margin-top: 14px;
}

.tree-row {
  width: 100%;
  min-height: 34px;
  justify-content: start;
  gap: 7px;
  border: 0;
  background: transparent;
  color: var(--muted);
  padding: 6px 8px;
  text-align: left;
}

.tree-row.active,
.tree-row:hover {
  background: var(--surface-alt);
  color: var(--text);
}

.tree-row span:nth-last-child(2) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-row small {
  margin-left: auto;
}

.chevron {
  transition: transform 0.14s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.chevron-space {
  width: 15px;
}

.toolbar {
  margin-bottom: 22px;
}

.toolbar button,
.explorer header button {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 8px 12px;
}

.list {
  display: grid;
  gap: 12px;
}

.row,
.empty {
  padding: 18px 20px;
}

.row {
  justify-content: space-between;
  gap: 16px;
}

.row a {
  min-width: 0;
  text-decoration: none;
}

.row h2 {
  margin-bottom: 6px;
  font-size: 20px;
}

.row-actions {
  gap: 8px;
}

.row-actions button,
.icon-link {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
}

.icon-link {
  border: 1px solid var(--border);
  border-radius: 6px;
}

.empty {
  color: var(--muted);
}

@media (max-width: 860px) {
  .page {
    grid-template-columns: 1fr;
  }

  .explorer {
    position: static;
  }

  .tree {
    display: flex;
    overflow-x: auto;
    padding-bottom: 3px;
  }

  .tree-row {
    width: auto;
    min-width: max-content;
    flex: 0 0 auto;
  }
}

@media (max-width: 560px) {
  .page {
    gap: 16px;
  }

  .explorer {
    padding: 12px;
  }

  .explorer header {
    align-items: flex-start;
  }

  .search,
  .new-folder {
    margin-top: 10px;
  }

  h1 {
    font-size: 36px;
  }

  .toolbar,
  .row {
    align-items: stretch;
    flex-direction: column;
  }

  .row-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
