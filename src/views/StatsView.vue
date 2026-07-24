<script setup lang="ts">
import { onMounted, ref } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { getArticleStats } from '@/lib/articles'

interface StatRow {
  key: string
  total: number
  draft: number
  archived: number
}

const rows = ref<StatRow[]>([])
const yearly = ref<StatRow[]>([])

onMounted(async () => {
  const articles = await getArticleStats()
  const monthMap = new Map<string, StatRow>()
  const yearMap = new Map<string, StatRow>()

  for (const article of articles) {
    const date = new Date(article.created_at)
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const yearKey = String(date.getFullYear())
    for (const [map, key] of [
      [monthMap, monthKey],
      [yearMap, yearKey],
    ] as const) {
      const row = map.get(key) ?? { key, total: 0, draft: 0, archived: 0 }
      row.total += 1
      if (article.status === 'draft') row.draft += 1
      if (article.status === 'archived') row.archived += 1
      map.set(key, row)
    }
  }

  rows.value = [...monthMap.values()].sort((a, b) => b.key.localeCompare(a.key))
  yearly.value = [...yearMap.values()].sort((a, b) => b.key.localeCompare(a.key))
})
</script>

<template>
  <AppShell>
    <header class="header">
      <h1>Stats</h1>
      <p>Article counts grouped by month and year.</p>
    </header>

    <section class="grid">
      <div>
        <h2>By month</h2>
        <table>
          <thead>
            <tr><th>Month</th><th>Total</th><th>Draft</th><th>Archived</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td>{{ row.key }}</td><td>{{ row.total }}</td><td>{{ row.draft }}</td><td>{{ row.archived }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <h2>By year</h2>
        <table>
          <thead>
            <tr><th>Year</th><th>Total</th><th>Draft</th><th>Archived</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in yearly" :key="row.key">
              <td>{{ row.key }}</td><td>{{ row.total }}</td><td>{{ row.draft }}</td><td>{{ row.archived }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </AppShell>
</template>

<style scoped>
.header {
  max-width: 980px;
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

h2 {
  margin-bottom: 18px;
  font-size: 28px;
}

p {
  color: var(--muted);
}

.grid {
  display: grid;
  max-width: 980px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  margin: 0 auto;
}

.grid > div {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 24px;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  border-bottom: 1px solid var(--border);
  padding: 12px 8px;
  text-align: left;
}

th {
  color: var(--muted);
  font-weight: 650;
}

@media (max-width: 900px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
