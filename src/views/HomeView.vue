<script setup lang="ts">
import { ChevronRight, Edit3, FileText, Folder, FolderPlus, GripVertical, Plus, Search, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import {
  createArticle,
  createFolder,
  deleteDraftArticle,
  deleteFolder,
  listArticles,
  listFolders,
  moveArticleToFolder,
  renameArticleTitle,
  updateFolderName,
} from '@/lib/articles'
import { user } from '@/lib/auth'
import type { Article, DraftFolder } from '@/lib/types'

type TreeRow =
  | {
      type: 'folder'
      folder: DraftFolder
      depth: number
    }
  | {
      type: 'article'
      article: Article
      depth: number
    }

interface FolderArticleRow {
  type: 'folder' | 'article'
  depth: number
}

interface FolderOption {
  id: string
  name: string
  depth: number
}

type PendingDelete =
  | { type: 'folder'; folder: DraftFolder; title: string; description: string }
  | { type: 'article'; article: Article; title: string; description: string }

interface PointerMove {
  article: Article
  pointerId: number
  startX: number
  startY: number
  x: number
  y: number
  moved: boolean
}

const router = useRouter()
const articles = ref<Article[]>([])
const folders = ref<DraftFolder[]>([])
const loading = ref(true)
const creating = ref(false)
const folderName = ref('')
const deletingId = ref('')
const deletingFolderId = ref('')
const renamingId = ref('')
const editingItem = ref<{ type: 'folder' | 'article'; id: string } | null>(null)
const editingName = ref('')
const pendingDelete = ref<PendingDelete | null>(null)
const pointerMove = ref<PointerMove | null>(null)
const moveTarget = ref<string | null | undefined>(undefined)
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
const treeRows = computed(() => flattenTree(null, 0))
const folderOptions = computed(() => flattenFolderOptions(null, 0))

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

function requestDeleteFolder(folder: DraftFolder) {
  const childCount = folders.value.filter((item) => item.parent_id === folder.id).length
  const articleCount = folderArticleCount(folder.id)
  pendingDelete.value = {
    type: 'folder',
    folder,
    title: `Delete "${folder.name}"`,
    description: `${articleCount} draft(s) will move to All drafts.${childCount ? ` ${childCount} child folder(s) will also be deleted.` : ''}`,
  }
}

async function removeFolder(folder: DraftFolder) {
  if (deletingFolderId.value) return
  deletingFolderId.value = folder.id
  try {
    await deleteFolder(folder.id)
    if (selectedFolder.value === folder.id || isDescendantFolder(selectedFolder.value, folder.id)) selectedFolder.value = null
    await load()
  } finally {
    deletingFolderId.value = ''
  }
}

function startRenameFolder(folder: DraftFolder) {
  editingItem.value = { type: 'folder', id: folder.id }
  editingName.value = folder.name
}

function startRenameArticle(article: Article) {
  editingItem.value = { type: 'article', id: article.id }
  editingName.value = article.title || 'Untitled'
}

function cancelRename() {
  editingItem.value = null
  editingName.value = ''
}

function isEditing(type: 'folder' | 'article', id: string) {
  return editingItem.value?.type === type && editingItem.value.id === id
}

async function commitRename() {
  const target = editingItem.value
  const nextName = editingName.value.trim()
  if (!target || !nextName) {
    cancelRename()
    return
  }
  if (renamingId.value) return
  const current =
    target.type === 'folder'
      ? folders.value.find((folder) => folder.id === target.id)?.name
      : articles.value.find((article) => article.id === target.id)?.title
  if (nextName === current) {
    cancelRename()
    return
  }
  renamingId.value = target.id
  try {
    if (target.type === 'folder') await updateFolderName(target.id, nextName)
    else await renameArticleTitle(target.id, nextName)
    cancelRename()
    await load()
  } finally {
    renamingId.value = ''
  }
}

async function move(article: Article, folderId: string | null) {
  if (article.folder_id === folderId) return
  await moveArticleToFolder(article.id, folderId)
  await load()
}

function requestDeleteArticle(article: Article) {
  pendingDelete.value = {
    type: 'article',
    article,
    title: `Delete "${article.title || 'Untitled'}"`,
    description: 'This draft will be moved to Trash. You can restore it from Trash.',
  }
}

async function remove(article: Article) {
  if (deletingId.value) return
  deletingId.value = article.id
  try {
    await deleteDraftArticle(article.id)
    await load()
  } finally {
    deletingId.value = ''
  }
}

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target) return
  if (target.type === 'folder') await removeFolder(target.folder)
  else await remove(target.article)
  pendingDelete.value = null
}

function flattenTree(parentId: string | null, depth: number): TreeRow[] {
  const folderRows = folders.value
    .filter((folder) => folder.parent_id === parentId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap<TreeRow>((folder) => {
      const row: TreeRow = { type: 'folder', folder, depth }
      return expanded.value.has(folder.id) ? [row, ...flattenTree(folder.id, depth + 1)] : [row]
    })
  const articleRows = articles.value
    .filter((article) => article.folder_id === parentId)
    .sort((a, b) => a.title.localeCompare(b.title))
    .map<TreeRow>((article) => ({ type: 'article', article, depth }))
  return [...folderRows, ...articleRows]
}

function flattenFolderOptions(parentId: string | null, depth: number): FolderOption[] {
  return folders.value
    .filter((folder) => folder.parent_id === parentId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((folder) => [{ id: folder.id, name: folder.name, depth }, ...flattenFolderOptions(folder.id, depth + 1)])
}

function folderArticleCount(folderId: string) {
  return articles.value.filter((article) => article.folder_id === folderId).length
}

function isDescendantFolder(folderId: string | null, parentId: string) {
  if (!folderId) return false
  let current = folders.value.find((folder) => folder.id === folderId)
  while (current) {
    if (current.parent_id === parentId) return true
    current = folders.value.find((folder) => folder.id === current?.parent_id)
  }
  return false
}

function hasChildren(folderId: string) {
  return folders.value.some((folder) => folder.parent_id === folderId) || articles.value.some((article) => article.folder_id === folderId)
}

function toggleFolder(folderId: string) {
  const next = new Set(expanded.value)
  if (next.has(folderId)) next.delete(folderId)
  else next.add(folderId)
  expanded.value = next
}

function startPointerMove(event: PointerEvent, article: Article) {
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  pointerMove.value = {
    article,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    moved: false,
  }
  moveTarget.value = undefined
}

function trackPointerMove(event: PointerEvent) {
  const activeMove = pointerMove.value
  if (!activeMove || activeMove.pointerId !== event.pointerId) return
  activeMove.x = event.clientX
  activeMove.y = event.clientY
  activeMove.moved ||= Math.abs(event.clientX - activeMove.startX) + Math.abs(event.clientY - activeMove.startY) > 6
  if (!activeMove.moved) return
  const element = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null
  const target = element?.closest<HTMLElement>('[data-move-target]')
  moveTarget.value = target ? target.dataset.moveTarget || null : undefined
}

async function finishPointerMove(event: PointerEvent) {
  const activeMove = pointerMove.value
  if (!activeMove || activeMove.pointerId !== event.pointerId) return
  const targetId = moveTarget.value
  pointerMove.value = null
  moveTarget.value = undefined
  if (!activeMove.moved || targetId === undefined) return
  await move(activeMove.article, targetId)
}

function cancelPointerMove() {
  pointerMove.value = null
  moveTarget.value = undefined
}

function isMoveTarget(folderId: string | null) {
  return pointerMove.value?.moved && moveTarget.value === folderId
}

function rowDepth(row: FolderArticleRow) {
  return `${10 + row.depth * 18}px`
}

async function moveFromSelect(article: Article, event: Event) {
  const folderId = (event.target as HTMLSelectElement).value || null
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
          <div
            class="tree-row folder-row"
            :class="{ active: selectedFolder === null, 'move-target': isMoveTarget(null) }"
            data-move-target=""
          >
            <button type="button" class="tree-main" @click="selectedFolder = null">
              <FileText :size="17" />
              <span>All drafts</span>
              <small>{{ articles.length }}</small>
            </button>
          </div>
          <template v-for="row in treeRows" :key="row.type === 'folder' ? row.folder.id : row.article.id">
            <div
              v-if="row.type === 'folder'"
              class="tree-row folder-row"
              :class="{ active: selectedFolder === row.folder.id, 'move-target': isMoveTarget(row.folder.id) }"
              :style="{ paddingLeft: rowDepth(row) }"
              :data-move-target="row.folder.id"
            >
              <button
                v-if="hasChildren(row.folder.id)"
                type="button"
                class="chevron-button"
                :title="expanded.has(row.folder.id) ? 'Collapse folder' : 'Expand folder'"
                @click.stop="toggleFolder(row.folder.id)"
              >
                <ChevronRight :size="15" class="chevron" :class="{ open: expanded.has(row.folder.id) }" />
              </button>
              <span v-else class="chevron-space"></span>
              <div class="tree-main" @click="!isEditing('folder', row.folder.id) && (selectedFolder = row.folder.id)">
                <Folder :size="17" />
                <input
                  v-if="isEditing('folder', row.folder.id)"
                  v-model="editingName"
                  class="tree-name-input"
                  autofocus
                  @click.stop
                  @keydown.enter.prevent="commitRename"
                  @keydown.esc.prevent="cancelRename"
                  @blur="commitRename"
                />
                <span v-else>{{ row.folder.name }}</span>
                <small>{{ folderArticleCount(row.folder.id) }}</small>
              </div>
              <button
                type="button"
                class="tree-action"
                title="Rename folder"
                :disabled="renamingId === row.folder.id"
                @click.stop="startRenameFolder(row.folder)"
              >
                <Edit3 :size="15" />
              </button>
              <button
                type="button"
                class="tree-action"
                title="Delete folder"
                :disabled="deletingFolderId === row.folder.id"
                @click.stop="requestDeleteFolder(row.folder)"
              >
                <Trash2 :size="15" />
              </button>
            </div>
            <div
              v-else
              class="tree-row article-leaf"
              :style="{ paddingLeft: rowDepth({ ...row, depth: row.depth + 1 }) }"
            >
              <div class="tree-main" @click="!isEditing('article', row.article.id) && router.push(`/articles/${row.article.id}`)">
                <FileText :size="15" />
                <input
                  v-if="isEditing('article', row.article.id)"
                  v-model="editingName"
                  class="tree-name-input"
                  autofocus
                  @click.stop
                  @keydown.enter.prevent="commitRename"
                  @keydown.esc.prevent="cancelRename"
                  @blur="commitRename"
                />
                <span v-else>{{ row.article.title || 'Untitled' }}</span>
              </div>
              <button
                type="button"
                class="tree-action"
                title="Rename draft"
                :disabled="renamingId === row.article.id"
                @click.stop="startRenameArticle(row.article)"
              >
                <Edit3 :size="15" />
              </button>
              <button
                type="button"
                class="tree-action drag-handle"
                title="Drag to folder"
                @pointerdown.stop.prevent="startPointerMove($event, row.article)"
                @pointermove.stop="trackPointerMove"
                @pointerup.stop="finishPointerMove"
                @pointercancel.stop="cancelPointerMove"
              >
                <GripVertical :size="15" />
              </button>
            </div>
          </template>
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
          <article
            v-for="article in visibleArticles"
            :key="article.id"
            class="row"
          >
            <RouterLink :to="`/articles/${article.id}`">
              <h2>{{ article.title || 'Untitled' }}</h2>
              <p>Updated {{ new Date(article.updated_at).toLocaleString() }}</p>
            </RouterLink>
            <div class="row-actions">
              <label class="move-control">
                <span>Move</span>
                <select :value="article.folder_id ?? ''" @change="moveFromSelect(article, $event)">
                  <option value="">All drafts</option>
                  <option v-for="folder in folderOptions" :key="folder.id" :value="folder.id">
                    {{ `${'  '.repeat(folder.depth)}${folder.name}` }}
                  </option>
                </select>
              </label>
              <RouterLink class="icon-link" :to="`/articles/${article.id}`" title="Edit"><Edit3 :size="18" /></RouterLink>
              <button
                type="button"
                class="drag-handle"
                title="Drag to folder"
                @pointerdown.stop.prevent="startPointerMove($event, article)"
                @pointermove.stop="trackPointerMove"
                @pointerup.stop="finishPointerMove"
                @pointercancel.stop="cancelPointerMove"
              >
                <GripVertical :size="18" />
              </button>
              <button type="button" title="Delete draft" :disabled="deletingId === article.id" @click.stop="requestDeleteArticle(article)">
                <Trash2 :size="18" />
              </button>
            </div>
          </article>
          <section v-if="visibleArticles.length === 0" class="empty">No drafts in this folder.</section>
        </section>
      </main>
    </section>

    <div v-if="pendingDelete" class="confirm-backdrop" @click.self="pendingDelete = null">
      <section class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="delete-title">
        <h2 id="delete-title">{{ pendingDelete.title }}</h2>
        <p>{{ pendingDelete.description }}</p>
        <div class="confirm-actions">
          <button type="button" @click="pendingDelete = null">Cancel</button>
          <button type="button" class="danger" :disabled="!!deletingId || !!deletingFolderId" @click="confirmDelete">Delete</button>
        </div>
      </section>
    </div>
    <div
      v-if="pointerMove?.moved"
      class="move-ghost"
      :style="{ transform: `translate(${pointerMove.x + 14}px, ${pointerMove.y + 14}px)` }"
    >
      <FileText :size="16" />
      <span>{{ pointerMove.article.title || 'Untitled' }}</span>
    </div>
  </AppShell>
</template>

<style scoped>
.page {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 22px;
  min-width: 0;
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
  min-width: 0;
}

.explorer header,
.toolbar,
.row,
.row-actions {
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
  min-width: 0;
  max-height: min(52vh, 520px);
  overflow: auto;
}

.tree-row {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 34px;
  justify-content: start;
  border: 0;
  background: transparent;
  color: var(--muted);
  padding: 2px 4px;
  text-align: left;
  text-decoration: none;
  border-radius: 6px;
  min-width: 0;
}

.folder-row.active,
.tree-row:hover,
.article-leaf.router-link-active {
  background: var(--surface-alt);
  color: var(--text);
}

.folder-row.move-target {
  background: color-mix(in srgb, var(--accent) 14%, var(--surface));
  box-shadow: inset 0 0 0 1px var(--accent);
  color: var(--text);
}

.tree-main,
.article-leaf {
  min-width: 0;
}

.tree-main {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  gap: 7px;
  min-height: 30px;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 4px;
  text-align: left;
}

.tree-main span,
.article-leaf span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-name-input {
  min-width: 0;
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--accent);
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: text;
  outline: 0;
  padding: 1px 0;
}

.tree-main small {
  margin-left: auto;
}

.chevron-button,
.tree-action {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  place-items: center;
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0;
}

.tree-action {
  opacity: 0;
}

.tree-row:hover .tree-action,
.tree-action:focus-visible {
  opacity: 1;
}

.drag-handle {
  cursor: grab;
  touch-action: none;
}

.drag-handle:active {
  cursor: grabbing;
}

.article-leaf {
  gap: 7px;
  padding-top: 7px;
  padding-bottom: 7px;
  touch-action: pan-y;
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
  min-width: 0;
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
  min-width: 0;
  touch-action: pan-y;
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

.move-control {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 13px;
}

.move-control select {
  max-width: 160px;
  min-height: 38px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  padding: 0 28px 0 10px;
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

.confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  background: rgb(18 18 18 / 0.28);
  padding: 18px;
}

.confirm-card {
  width: min(420px, 100%);
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 18px 60px rgb(0 0 0 / 0.18);
  padding: 22px;
}

.confirm-card h2 {
  margin-bottom: 8px;
  font-size: 22px;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}

.confirm-actions button {
  min-height: 38px;
  padding: 8px 14px;
}

.confirm-actions .danger {
  border-color: #b42318;
  background: #b42318;
  color: #fff;
}

.move-ghost {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 60;
  display: flex;
  max-width: 240px;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  border: 1px solid var(--accent);
  border-radius: 6px;
  background: var(--surface);
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.18);
  color: var(--text);
  padding: 8px 10px;
  pointer-events: none;
}

.move-ghost span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 860px) {
  .page {
    grid-template-columns: 1fr;
    gap: 18px;
  }

  .explorer {
    position: static;
  }

  .tree {
    max-height: 300px;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .tree-action {
    opacity: 1;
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

  .toolbar button {
    justify-content: center;
  }

  .row-actions {
    width: 100%;
    justify-content: space-between;
  }

  .move-control {
    flex: 1 1 auto;
  }

  .move-control select {
    max-width: none;
    width: 100%;
  }
}
</style>
