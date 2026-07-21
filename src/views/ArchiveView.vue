<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { listArticles, restoreArticle } from '@/lib/articles'
import type { Article } from '@/lib/types'

const articles = ref<Article[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  articles.value = await listArticles('archived')
  loading.value = false
}

async function restore(id: string) {
  await restoreArticle(id)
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
        <button type="button" title="Restore" @click="restore(article.id)"><RotateCcw :size="18" /></button>
      </article>
    </section>
  </AppShell>
</template>

<style scoped>
.toolbar {
  margin-bottom: 22px;
}

h1,
h2,
p {
  margin: 0;
}

h1 {
  font-size: 30px;
}

p {
  color: var(--muted);
}

.list {
  display: grid;
  gap: 10px;
}

.row,
.empty {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 16px;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.row h2 {
  margin-bottom: 6px;
  font-size: 18px;
}

.row button {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
}

.empty {
  color: var(--muted);
}
</style>
