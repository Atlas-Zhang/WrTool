<script setup lang="ts">
import { FileText, Image, PencilLine } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { getArticleStats } from '@/lib/articles'
import type { Article } from '@/lib/types'

type StatArticle = Pick<Article, 'id' | 'created_at' | 'updated_at' | 'status' | 'word_count' | 'image_count'>

interface StatRow {
  key: string
  total: number
  draft: number
  archived: number
  words: number
  images: number
}

interface DayCell extends StatRow {
  date: Date
  dateKey: string
  level: number
}

const articles = ref<StatArticle[]>([])
const selectedYear = ref(new Date().getFullYear())

const availableYears = computed(() => {
  const years = new Set([new Date().getFullYear()])
  for (const article of articles.value) years.add(new Date(article.updated_at).getFullYear())
  return [...years].sort((a, b) => b - a)
})

const selectedYearArticles = computed(() =>
  articles.value.filter((article) => new Date(article.updated_at).getFullYear() === selectedYear.value),
)

const totalWords = computed(() => selectedYearArticles.value.reduce((sum, article) => sum + (article.word_count ?? 0), 0))
const totalImages = computed(() =>
  selectedYearArticles.value.reduce((sum, article) => sum + (article.image_count ?? 0), 0),
)
const draftCount = computed(() => selectedYearArticles.value.filter((article) => article.status === 'draft').length)

const dailyRows = computed(() => buildRows('day'))
const monthlyRows = computed(() => buildRows('month'))
const yearlyRows = computed(() => buildRows('year'))
const heatmapWeeks = computed(() => buildHeatmap())
const heatmapColumnStyle = computed(() => ({ '--week-count': heatmapWeeks.value.length }))
const heatmapTotal = computed(() => heatmapWeeks.value.flat().filter((day) => day.total > 0).length)
const monthLabels = computed(() => {
  const labels: Array<{ label: string; index: number }> = []
  let last = ''
  heatmapWeeks.value.forEach((week, index) => {
    const first = week[0]
    const label = first.date.toLocaleString(undefined, { month: 'short' })
    if (label !== last && first.date.getDate() <= 7) {
      labels.push({ label, index })
      last = label
    }
  })
  return labels
})

onMounted(async () => {
  articles.value = await getArticleStats()
  selectedYear.value = availableYears.value[0] ?? new Date().getFullYear()
})

function buildRows(unit: 'day' | 'month' | 'year') {
  const map = new Map<string, StatRow>()
  const source = unit === 'year' ? articles.value : selectedYearArticles.value
  for (const article of source) {
    const date = new Date(article.updated_at)
    const key = formatKey(date, unit)
    const row = map.get(key) ?? { key, total: 0, draft: 0, archived: 0, words: 0, images: 0 }
    row.total += 1
    row.words += article.word_count ?? 0
    row.images += article.image_count ?? 0
    if (article.status === 'draft') row.draft += 1
    if (article.status === 'archived') row.archived += 1
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key))
}

function buildHeatmap() {
  const yearStart = new Date(selectedYear.value, 0, 1)
  const yearEnd = new Date(selectedYear.value, 11, 31)
  const start = startOfWeek(yearStart)
  const end = endOfWeek(yearEnd)
  const daily = new Map(dailyRows.value.map((row) => [row.key, row]))
  const weeks: DayCell[][] = []
  const maxWords = Math.max(...dailyRows.value.map((row) => row.words), 1)

  const weekCount = Math.floor((end.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1
  for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
    const week: DayCell[] = []
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const date = addDays(start, weekIndex * 7 + dayIndex)
      const dateKey = formatKey(date, 'day')
      const row = daily.get(dateKey) ?? { key: dateKey, total: 0, draft: 0, archived: 0, words: 0, images: 0 }
      const isSelectedYear = date.getFullYear() === selectedYear.value
      week.push({
        ...row,
        total: isSelectedYear ? row.total : 0,
        draft: isSelectedYear ? row.draft : 0,
        archived: isSelectedYear ? row.archived : 0,
        words: isSelectedYear ? row.words : 0,
        images: isSelectedYear ? row.images : 0,
        date,
        dateKey,
        level: !isSelectedYear || row.words === 0 ? 0 : Math.min(4, Math.ceil((row.words / maxWords) * 4)),
      })
    }
    weeks.push(week)
  }
  return weeks
}

function formatKey(date: Date, unit: 'day' | 'month' | 'year') {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  if (unit === 'year') return String(year)
  if (unit === 'month') return `${year}-${month}`
  return `${year}-${month}-${day}`
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function startOfWeek(date: Date) {
  const copy = startOfDay(date)
  copy.setDate(copy.getDate() - copy.getDay())
  return copy
}

function endOfWeek(date: Date) {
  const copy = startOfDay(date)
  copy.setDate(copy.getDate() + (6 - copy.getDay()))
  return copy
}

function addDays(date: Date, days: number) {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}
</script>

<template>
  <AppShell>
    <header class="header">
      <h1>Stats</h1>
      <p>Writing activity, words, images, and archive status.</p>
    </header>

    <section class="summary">
      <article>
        <FileText :size="20" />
        <span>Articles</span>
        <strong>{{ selectedYearArticles.length }}</strong>
        <small>{{ draftCount }} drafts</small>
      </article>
      <article>
        <PencilLine :size="20" />
        <span>Edited words</span>
        <strong>{{ totalWords.toLocaleString() }}</strong>
        <small>Current article totals</small>
      </article>
      <article>
        <Image :size="20" />
        <span>Uploaded images</span>
        <strong>{{ totalImages.toLocaleString() }}</strong>
        <small>Referenced in drafts</small>
      </article>
    </section>

    <section class="activity-layout">
      <section class="heatmap-panel">
        <header>
          <div>
            <h2>{{ heatmapTotal }} writing days in {{ selectedYear }}</h2>
            <p>{{ totalWords.toLocaleString() }} words and {{ totalImages.toLocaleString() }} images this year.</p>
          </div>
          <div class="legend"><span>Less</span><i v-for="level in 5" :key="level" :data-level="level - 1"></i><span>More</span></div>
        </header>
        <div class="heatmap" :style="heatmapColumnStyle">
          <div class="months">
            <span v-for="month in monthLabels" :key="`${month.label}-${month.index}`" :style="{ gridColumn: `${month.index + 1}` }">{{ month.label }}</span>
          </div>
          <div class="weekday-labels"><span>Mon</span><span>Wed</span><span>Fri</span></div>
          <div class="weeks">
            <div v-for="(week, weekIndex) in heatmapWeeks" :key="weekIndex" class="week">
              <span
                v-for="day in week"
                :key="day.dateKey"
                class="day"
                :data-level="day.level"
                :title="`${day.dateKey}: ${day.total} articles, ${day.words} words, ${day.images} images`"
              ></span>
            </div>
          </div>
        </div>
      </section>

      <aside class="year-filter" aria-label="Select statistics year">
        <button
          v-for="year in availableYears"
          :key="year"
          type="button"
          :class="{ active: year === selectedYear }"
          @click="selectedYear = year"
        >
          {{ year }}
        </button>
      </aside>
    </section>

    <section class="grid">
      <div>
        <h2>By day</h2>
        <table>
          <thead>
            <tr><th>Day</th><th>Articles</th><th>Words</th><th>Images</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in dailyRows.slice(0, 14)" :key="row.key">
              <td data-label="Day">{{ row.key }}</td><td data-label="Articles">{{ row.total }}</td><td data-label="Words">{{ row.words }}</td><td data-label="Images">{{ row.images }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <h2>By month</h2>
        <table>
          <thead>
            <tr><th>Month</th><th>Total</th><th>Draft</th><th>Archived</th><th>Words</th><th>Images</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in monthlyRows" :key="row.key">
              <td data-label="Month">{{ row.key }}</td><td data-label="Total">{{ row.total }}</td><td data-label="Draft">{{ row.draft }}</td><td data-label="Archived">{{ row.archived }}</td><td data-label="Words">{{ row.words }}</td><td data-label="Images">{{ row.images }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div>
        <h2>By year</h2>
        <table>
          <thead>
            <tr><th>Year</th><th>Total</th><th>Draft</th><th>Archived</th><th>Words</th><th>Images</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in yearlyRows" :key="row.key">
              <td data-label="Year">{{ row.key }}</td><td data-label="Total">{{ row.total }}</td><td data-label="Draft">{{ row.draft }}</td><td data-label="Archived">{{ row.archived }}</td><td data-label="Words">{{ row.words }}</td><td data-label="Images">{{ row.images }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </AppShell>
</template>

<style scoped>
.header,
.summary,
.activity-layout,
.grid {
  max-width: 1120px;
  margin-right: auto;
  margin-left: auto;
}

.header {
  margin-bottom: 24px;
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
  font-size: 24px;
}

p,
small {
  color: var(--muted);
}

.summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.summary article,
.heatmap-panel,
.grid > div,
.year-filter {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.summary article {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  gap: 4px 12px;
  padding: 18px;
}

.summary svg {
  grid-row: span 3;
  color: var(--accent);
}

.summary span {
  color: var(--muted);
  font-size: 14px;
}

.summary strong {
  font-size: 30px;
  line-height: 1;
}

.activity-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 124px;
  gap: 18px;
  margin-bottom: 18px;
  min-width: 0;
}

.heatmap-panel {
  padding: 20px;
  min-width: 0;
}

.heatmap-panel header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.heatmap-panel p {
  margin-top: 6px;
  font-size: 14px;
}

.legend {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: 13px;
}

.legend i,
.day {
  width: 12px;
  height: 12px;
  border-radius: 3px;
}

.heatmap {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 8px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: thin;
}

.months {
  display: grid;
  min-width: 820px;
  grid-column: 2;
  grid-template-columns: repeat(var(--week-count), 12px);
  gap: 4px;
  color: var(--muted);
  font-size: 12px;
}

.weekday-labels {
  display: grid;
  grid-template-rows: repeat(7, 12px);
  gap: 4px;
  color: var(--muted);
  font-size: 12px;
}

.weekday-labels span:nth-child(1) {
  grid-row: 2;
}

.weekday-labels span:nth-child(2) {
  grid-row: 4;
}

.weekday-labels span:nth-child(3) {
  grid-row: 6;
}

.weeks {
  display: grid;
  min-width: 820px;
  grid-template-columns: repeat(var(--week-count), 12px);
  gap: 4px;
}

.week {
  display: grid;
  grid-template-rows: repeat(7, 12px);
  gap: 4px;
}

.year-filter {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-self: start;
  padding: 8px;
}

.year-filter button {
  min-height: 40px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font: inherit;
}

.year-filter button:hover,
.year-filter button.active {
  background: var(--accent);
  color: white;
}

.day,
.legend i {
  border: 1px solid color-mix(in srgb, var(--border) 72%, transparent);
  background: var(--surface-alt);
}

[data-level='1'] {
  background: #b8e6c7;
}

[data-level='2'] {
  background: #6dca8a;
}

[data-level='3'] {
  background: #2fa35a;
}

[data-level='4'] {
  background: #176c38;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.grid > div {
  overflow-x: auto;
  padding: 22px;
}

.grid > div:first-child {
  grid-column: 1 / -1;
}

table {
  width: 100%;
  min-width: 560px;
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
  .summary,
  .activity-layout,
  .grid {
    grid-template-columns: 1fr;
  }

  .year-filter {
    order: -1;
    flex-direction: row;
    overflow-x: auto;
    padding: 6px;
  }

  .year-filter button {
    min-width: 74px;
    padding: 0 14px;
  }
}

@media (max-width: 640px) {
  .header,
  .summary,
  .activity-layout,
  .grid {
    max-width: none;
    width: 100%;
  }

  .header {
    margin-bottom: 16px;
  }

  h1 {
    font-size: 32px;
  }

  h2 {
    font-size: 20px;
  }

  .summary {
    gap: 10px;
  }

  .summary article {
    grid-template-columns: 30px minmax(0, 1fr);
    padding: 14px;
  }

  .summary strong {
    font-size: 24px;
  }

  .heatmap-panel {
    padding: 14px;
  }

  .heatmap-panel header {
    display: grid;
    gap: 12px;
  }

  .legend {
    justify-content: flex-start;
  }

  .legend i,
  .day {
    width: 11px;
    height: 11px;
    border-radius: 3px;
  }

  .heatmap {
    grid-template-columns: 24px max-content;
    gap: 6px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    padding-bottom: 10px;
  }

  .months,
  .weeks {
    min-width: 686px;
    grid-template-columns: repeat(var(--week-count), 10px);
    gap: 3px;
  }

  .weekday-labels,
  .week {
    grid-template-rows: repeat(7, 10px);
    gap: 3px;
  }

  .weekday-labels {
    align-items: center;
    font-size: 10px;
  }

  .months {
    overflow: hidden;
    font-size: 10px;
  }

  .day {
    width: 10px;
    height: 10px;
    border-radius: 2px;
  }

  .legend i {
    width: 8px;
    height: 8px;
  }

  .grid {
    gap: 12px;
  }

  .grid > div {
    overflow: visible;
    padding: 14px;
  }

  table {
    min-width: 0;
  }

  thead {
    display: none;
  }

  tbody,
  tr,
  td {
    display: block;
  }

  tr {
    border-bottom: 1px solid var(--border);
    padding: 10px 0;
  }

  tr:last-child {
    border-bottom: 0;
  }

  td {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    border-bottom: 0;
    padding: 5px 0;
    text-align: right;
  }

  td::before {
    content: attr(data-label);
    color: var(--muted);
    font-weight: 650;
    text-align: left;
  }
}
</style>
