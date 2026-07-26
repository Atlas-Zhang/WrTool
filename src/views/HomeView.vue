<script setup lang="ts">
import { Edit3, FolderPlus, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { createArticle, createFolder, deleteDraftArticle, listArticles, listFolders, moveArticleToFolder } from '@/lib/articles'
import { user } from '@/lib/auth'
import type { Article, DraftFolder } from '@/lib/types'

const router = useRouter()
const articles = ref<Article[]>([])
const folders = ref<DraftFolder[]>([])
const loading = ref(true)
const creating = ref(false)
const folderName = ref('')
const selectedFolder = ref('all')

const visibleArticles = computed(() => {
  if (selectedFolder.value === 'all') return articles.value
  if (selectedFolder.value === 'none') return articles.value.filter((article) => !article.folder_id)
  return articles.value.filter((article) => article.folder_id === selectedFolder.value)
})

async function load() {
  loading.value = true
  ;[articles.value, folders.value] = await Promise.all([listArticles('draft'), listFolders()])
  loading.value = false
}

async function createNew() {
  if (!user.value) return
  creating.value = true
  const article = await createArticle(user.value.id)
  creating.value = false
  await router.push(`/articles/${article.id}`)
}

async function addFolder() {
  if (!user.value || !folderName.value.trim()) return
  const folder = await createFolder(user.value.id, folderName.value)
  folderName.value = ''
  selectedFolder.value = folder.id
  await load()
}

async function move(article: Article, value: string) {
  await moveArticleToFolder(article.id, value || null)
  await load()
}

async function remove(article: Article) {
  await deleteDraftArticle(article.id)
  await load()
}

onMounted(load)
</script>

<template>
  <AppShell>
    <header class="toolbar">
      <div>
        <h1>Articles</h1>
        <p>{{ articles.length }} active drafts</p>
      </div>
      <button type="button" :disabled="creating" @click="createNew"><Plus :size="18" />New</button>
    </header>

    <section class="folders">
      <select v-model="selectedFolder" aria-label="Filter folder">
        <option value="all">All drafts</option>
        <option value="none">No folder</option>
        <option v-for="folder in folders" :key="folder.id" :value="folder.id">{{ folder.name }}</option>
      </select>
      <form @submit.prevent="addFolder">
        <input v-model="folderName" placeholder="New folder" />
        <button type="submit" :disabled="!folderName.trim()"><FolderPlus :size="17" /></button>
      </form>
    </section>

    <section v-if="loading" class="empty">Loading articles...</section>
    <section v-else-if="articles.length === 0" class="empty">No drafts yet.</section>
    <section v-else class="list">
      <article v-for="article in visibleArticles" :key="article.id" class="row">
        <RouterLink :to="`/articles/${article.id}`">
          <h2>{{ article.title || 'Untitled' }}</h2>
          <p>Updated {{ new Date(article.updated_at).toLocaleString() }}</p>
        </RouterLink>
        <div class="row-actions">
          <select :value="article.folder_id ?? ''" title="Move folder" @change="move(article, ($event.target as HTMLSelectElement).value)">
            <option value="">No folder</option>
            <option v-for="folder in folders" :key="folder.id" :value="folder.id">{{ folder.name }}</option>
          </select>
          <RouterLink class="icon-link" :to="`/articles/${article.id}`" title="Edit"><Edit3 :size="18" /></RouterLink>
          <button type="button" title="Delete draft" @click="remove(article)"><Trash2 :size="18" /></button>
        </div>
      </article>
      <section v-if="visibleArticles.length === 0" class="empty">No drafts in this folder.</section>
    </section>
  </AppShell>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 900px;
  margin: 0 auto 26px;
}

.folders {
  display: flex;
  max-width: 900px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 auto 16px;
}

.folders form {
  display: flex;
  gap: 8px;
}

.folders input,
.folders select,
.row-actions select {
  min-height: 38px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  padding: 8px 10px;
}

h1,
h2,
p {
  margin: 0;
}

h1 {
  font-size: clamp(34px, 6vw, 58px);
  letter-spacing: 0;
  line-height: 1;
}

p {
  color: var(--muted);
}

button {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 10px 16px;
}

.list {
  display: grid;
  max-width: 900px;
  gap: 12px;
  margin: 0 auto;
}

.row,
.empty {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 18px 20px;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.row a {
  text-decoration: none;
}

.row h2 {
  margin-bottom: 6px;
  font-size: 20px;
}

.row-actions {
  display: flex;
  align-items: center;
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
  max-width: 900px;
  margin: 0 auto;
  color: var(--muted);
}

@media (max-width: 560px) {
  .toolbar {
    align-items: flex-end;
  }

  .toolbar button {
    flex: none;
  }

  .folders,
  .row {
    align-items: stretch;
    flex-direction: column;
  }

  .folders form,
  .row-actions {
    width: 100%;
  }

  .folders input,
  .row-actions select {
    flex: 1;
  }
}
</style>
