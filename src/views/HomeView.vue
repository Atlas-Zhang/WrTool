<script setup lang="ts">
import { Edit3, Plus } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { createArticle, listArticles } from '@/lib/articles'
import { user } from '@/lib/auth'
import type { Article } from '@/lib/types'

const router = useRouter()
const articles = ref<Article[]>([])
const loading = ref(true)
const creating = ref(false)

async function load() {
  loading.value = true
  articles.value = await listArticles('draft')
  loading.value = false
}

async function createNew() {
  if (!user.value) return
  creating.value = true
  const article = await createArticle(user.value.id)
  creating.value = false
  await router.push(`/articles/${article.id}`)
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

    <section v-if="loading" class="empty">Loading articles...</section>
    <section v-else-if="articles.length === 0" class="empty">No drafts yet.</section>
    <section v-else class="list">
      <RouterLink v-for="article in articles" :key="article.id" class="row" :to="`/articles/${article.id}`">
        <div>
          <h2>{{ article.title || 'Untitled' }}</h2>
          <p>Updated {{ new Date(article.updated_at).toLocaleString() }}</p>
        </div>
        <Edit3 :size="18" />
      </RouterLink>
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
  text-decoration: none;
}

.row h2 {
  margin-bottom: 6px;
  font-size: 20px;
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
}
</style>
