<script setup lang="ts">
import { Edit3, RotateCcw } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { listArticles, listFolders, moveArticleToFolder, restoreArticle } from '@/lib/articles'
import type { Article, DraftFolder } from '@/lib/types'

const articles = ref<Article[]>([])
const folders = ref<DraftFolder[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  ;[articles.value, folders.value] = await Promise.all([listArticles('archived'), listFolders()])
  loading.value = false
}

async function restore(id: string) {
  await restoreArticle(id)
  await load()
}

async function move(article: Article, value: string) {
  await moveArticleToFolder(article.id, value || null)
  await load()
}

onMounted(load)
</script>

<template>
  <AppShell>
    <header class="toolbar">
      <div>
        <h1>Archive</h1>
        <p>{{ articles.length }} archived articles</p>
      </div>
    </header>
    <section v-if="loading" class="empty">Loading archive...</section>
    <section v-else-if="articles.length === 0" class="empty">Archive is empty.</section>
    <section v-else class="list">
      <article v-for="article in articles" :key="article.id" class="row">
        <div>
          <h2>{{ article.title || 'Untitled' }}</h2>
          <p>Archived {{ new Date(article.updated_at).toLocaleString() }}</p>
        </div>
        <div class="row-actions">
          <select :value="article.folder_id ?? ''" title="Move folder" @change="move(article, ($event.target as HTMLSelectElement).value)">
            <option value="">No folder</option>
            <option v-for="folder in folders" :key="folder.id" :value="folder.id">{{ folder.name }}</option>
          </select>
          <RouterLink class="icon-link" :to="`/articles/${article.id}`" title="Edit"><Edit3 :size="18" /></RouterLink>
          <button type="button" title="Restore" @click="restore(article.id)"><RotateCcw :size="18" /></button>
        </div>
      </article>
    </section>
  </AppShell>
</template>

<style scoped>
.toolbar {
  max-width: 900px;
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

.row h2 {
  margin-bottom: 6px;
  font-size: 20px;
}

.row button {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row-actions select {
  min-height: 42px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  padding: 8px 10px;
}

.icon-link {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 6px;
  text-decoration: none;
}

.empty {
  max-width: 900px;
  margin: 0 auto;
  color: var(--muted);
}

@media (max-width: 560px) {
  .row {
    align-items: stretch;
    flex-direction: column;
  }

  .row-actions {
    width: 100%;
  }

  .row-actions select {
    flex: 1;
  }
}
</style>
