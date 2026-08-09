<script setup lang="ts">
import { FileText, RotateCcw, Trash2 } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { listDeletedArticles, permanentlyDeleteArticle, restoreDeletedArticle } from '@/lib/articles'
import type { Article } from '@/lib/types'

const articles = ref<Article[]>([])
const loading = ref(true)
const restoringId = ref('')
const deletingId = ref('')
const pendingDelete = ref<Article | null>(null)

onMounted(load)

async function load() {
  loading.value = true
  articles.value = await listDeletedArticles()
  loading.value = false
}

async function restore(id: string) {
  if (restoringId.value) return
  restoringId.value = id
  try {
    await restoreDeletedArticle(id)
    await load()
  } finally {
    restoringId.value = ''
  }
}

async function remove(article: Article) {
  if (deletingId.value) return
  deletingId.value = article.id
  try {
    await permanentlyDeleteArticle(article.id)
    await load()
  } finally {
    deletingId.value = ''
  }
}

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target) return
  await remove(target)
  pendingDelete.value = null
}
</script>

<template>
  <AppShell>
    <header class="header">
      <h1>Trash</h1>
      <p>{{ articles.length }} deleted draft{{ articles.length === 1 ? '' : 's' }}</p>
    </header>

    <section v-if="loading" class="empty">Loading trash...</section>
    <section v-else-if="articles.length === 0" class="empty">Trash is empty.</section>
    <section v-else class="list">
      <article v-for="article in articles" :key="article.id" class="row">
        <div>
          <h2>{{ article.title || 'Untitled' }}</h2>
          <p>Deleted {{ new Date(article.deleted_at ?? article.updated_at).toLocaleString() }}</p>
        </div>
        <div class="row-actions">
          <button type="button" :disabled="restoringId === article.id || !!deletingId" @click="restore(article.id)">
            <RotateCcw :size="18" />
            <span>Restore</span>
          </button>
          <RouterLink class="icon-link" :to="`/articles/${article.id}`" title="Open"><FileText :size="18" /></RouterLink>
          <button
            type="button"
            class="danger"
            :disabled="deletingId === article.id || !!restoringId"
            @click="pendingDelete = article"
          >
            <Trash2 :size="18" />
            <span>Delete forever</span>
          </button>
        </div>
      </article>
    </section>

    <div v-if="pendingDelete" class="confirm-backdrop" @click.self="pendingDelete = null">
      <section class="confirm-card" role="dialog" aria-modal="true" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete "{{ pendingDelete.title || 'Untitled' }}" forever?</h2>
        <p>This draft and its linked images will be permanently removed. This cannot be undone.</p>
        <div class="confirm-actions">
          <button type="button" @click="pendingDelete = null">Cancel</button>
          <button type="button" class="danger" :disabled="!!deletingId" @click="confirmDelete">Delete forever</button>
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style scoped>
.header,
.list {
  max-width: 1120px;
  margin-right: auto;
  margin-left: auto;
}

.header {
  margin-bottom: 22px;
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

p,
small {
  color: var(--muted);
}

.list {
  display: grid;
  gap: 12px;
}

.row,
.empty {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
  padding: 18px 20px;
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
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  gap: 7px;
  padding: 0 12px;
}

.row-actions .icon-link {
  justify-content: center;
}

.icon-link {
  border: 1px solid var(--border);
  border-radius: 6px;
  text-decoration: none;
}

.row-actions .danger {
  border-color: #b42318;
  background: #b42318;
  color: #fff;
}

.empty {
  color: var(--muted);
  padding: 44px;
  text-align: center;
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

@media (max-width: 560px) {
  .row {
    align-items: stretch;
    flex-direction: column;
  }

  .row-actions {
    width: 100%;
    flex-wrap: wrap;
    justify-content: space-between;
  }

  .row-actions button {
    justify-content: center;
  }
}
</style>
