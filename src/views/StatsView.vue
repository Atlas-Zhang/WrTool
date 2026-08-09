<script setup lang="ts">
import { ChevronLeft, ChevronRight, FileText, Image, PencilLine } from 'lucide-vue-next'
import { computed, onMounted, ref, watch } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { getWritingActivity } from '@/lib/articles'
import type { WritingActivity } from '@/lib/types'

interface StatRow {
  key: string
  events: number
  articles: number
  words: number
  images: number
  created: number
  updated: number
  archived: number
  restored: number
}

interface DayCell extends StatRow {
  date: Date
  dateKey: string
  level: number
}

interface CalendarDayCell {
  key: string
  day: number
  row: StatRow | null
  level: number
}

const activities = ref<WritingActivity[]>([])
const selectedYear = ref(new Date().getFullYear())
const selectedDayKey = ref('')
const selectedMonthKey = ref('')
const dayMonth = ref({ year: new Date().getFullYear(), month: new Date().getMonth() })

const availableYears = computed(() => {
  const years = new Set([new Date().getFullYear()])
  for (const activity of activities.value) years.add(new Date(activity.created_at).getFullYear())
  return [...years].sort((a, b) => b - a)
})

const selectedYearActivities = computed(() =>
  activities.value.filter((activity) => new Date(activity.created_at).getFullYear() === selectedYear.value),
)

const totalWords = computed(() => selectedYearActivities.value.reduce((sum, activity) => sum + activity.word_delta, 0))
const totalImages = computed(() => selectedYearActivities.value.reduce((sum, activity) => sum + activity.image_delta, 0))
const changedArticles = computed(() => new Set(selectedYearActivities.value.map((activity) => activity.article_id).filter(Boolean)).size)
const totalEvents = computed(() => selectedYearActivities.value.length)

const dailyRows = computed(() => buildRows('day'))
const monthlyRows = computed(() => buildRows('month'))
const yearlyRows = computed(() => buildRows('year'))
const heatmapWeeks = computed(() => buildHeatmap())
const selectedDay = computed(() => heatmapWeeks.value.flat().find((day) => day.dateKey === selectedDayKey.value) ?? null)
const heatmapColumnStyle = computed(() => ({ '--week-count': heatmapWeeks.value.length }))
const heatmapTotal = computed(() => heatmapWeeks.value.flat().filter((day) => day.events > 0).length)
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

const dayMonthKey = computed(() => formatMonthKey(dayMonth.value.year, dayMonth.value.month))
const dayMonthLabel = computed(() =>
  new Date(dayMonth.value.year, dayMonth.value.month, 1).toLocaleString(undefined, { year: 'numeric', month: 'long' }),
)
const dayCalendarCells = computed(() => buildDayCalendar(dayMonth.value.year, dayMonth.value.month))
const dayListRows = computed(() => dailyRows.value.filter((row) => row.key.startsWith(dayMonthKey.value)))
const monthCells = computed(() => {
  const map = new Map(monthlyRows.value.map((row) => [row.key, row]))
  const maxScore = Math.max(...monthlyRows.value.map(activityScore), 1)
  return Array.from({ length: 12 }, (_, index) => {
    const key = formatMonthKey(selectedYear.value, index)
    const row = map.get(key) ?? null
    return {
      key,
      label: new Date(selectedYear.value, index, 1).toLocaleString(undefined, { month: 'short' }),
      row,
      level: !row || activityScore(row) === 0 ? 0 : Math.min(4, Math.ceil((activityScore(row) / maxScore) * 4)),
    }
  })
})
const monthListRows = computed(() => monthlyRows.value.filter((row) => row.key.startsWith(String(selectedYear.value))))

onMounted(async () => {
  activities.value = await getWritingActivity()
  selectedYear.value = availableYears.value[0] ?? new Date().getFullYear()
  syncMonthViews()
})

watch(selectedYear, syncMonthViews)

function buildRows(unit: 'day' | 'month' | 'year') {
  const map = new Map<string, StatRow>()
  const articleSets = new Map<string, Set<string>>()
  const source = unit === 'year' ? activities.value : selectedYearActivities.value
  for (const activity of source) {
    const date = new Date(activity.created_at)
    const key = formatKey(date, unit)
    const row =
      map.get(key) ?? { key, events: 0, articles: 0, words: 0, images: 0, created: 0, updated: 0, archived: 0, restored: 0 }
    row.events += 1
    if (activity.article_id) {
      let articleSet = articleSets.get(key)
      if (!articleSet) {
        articleSet = new Set()
        articleSets.set(key, articleSet)
      }
      articleSet.add(activity.article_id)
    }
    row.words += activity.word_delta
    row.images += activity.image_delta
    if (activity.event_type === 'article_created') row.created += 1
    if (activity.event_type === 'article_updated') row.updated += 1
    if (activity.event_type === 'article_archived') row.archived += 1
    if (activity.event_type === 'article_restored') row.restored += 1
    map.set(key, row)
  }
  for (const [key, row] of map) row.articles = articleSets.get(key)?.size ?? 0
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key))
}

function buildHeatmap() {
  const yearStart = new Date(selectedYear.value, 0, 1)
  const yearEnd = new Date(selectedYear.value, 11, 31)
  const start = startOfWeek(yearStart)
  const end = endOfWeek(yearEnd)
  const daily = new Map(dailyRows.value.map((row) => [row.key, row]))
  const weeks: DayCell[][] = []
  const maxScore = Math.max(...dailyRows.value.map(activityScore), 1)

  const weekCount = Math.floor((end.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1
  for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
    const week: DayCell[] = []
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const date = addDays(start, weekIndex * 7 + dayIndex)
      const dateKey = formatKey(date, 'day')
      const row =
        daily.get(dateKey) ?? { key: dateKey, events: 0, articles: 0, words: 0, images: 0, created: 0, updated: 0, archived: 0, restored: 0 }
      const isSelectedYear = date.getFullYear() === selectedYear.value
      week.push({
        ...row,
        events: isSelectedYear ? row.events : 0,
        articles: isSelectedYear ? row.articles : 0,
        archived: isSelectedYear ? row.archived : 0,
        created: isSelectedYear ? row.created : 0,
        updated: isSelectedYear ? row.updated : 0,
        restored: isSelectedYear ? row.restored : 0,
        words: isSelectedYear ? row.words : 0,
        images: isSelectedYear ? row.images : 0,
        date,
        dateKey,
        level: !isSelectedYear || activityScore(row) === 0 ? 0 : Math.min(4, Math.ceil((activityScore(row) / maxScore) * 4)),
      })
    }
    weeks.push(week)
  }
  return weeks
}

function activityScore(row: Pick<StatRow, 'words' | 'images' | 'events'>) {
  return Math.abs(row.words) + Math.abs(row.images) * 20 + row.events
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

function dayTitle(day: DayCell) {
  return `${day.dateKey}: ${day.events} events, ${day.words >= 0 ? '+' : ''}${day.words} words, ${day.images >= 0 ? '+' : ''}${day.images} images, ${day.created} created, ${day.updated} updated, ${day.archived} archived, ${day.restored} restored`
}

function selectDay(day: DayCell) {
  selectedDayKey.value = day.dateKey
}

function selectLatestActiveDay() {
  const latest = dailyRows.value.find((row) => row.events > 0)
  selectedDayKey.value = latest?.key ?? formatKey(new Date(selectedYear.value, 0, 1), 'day')
}

function syncMonthViews() {
  const year = selectedYear.value
  const latest = monthlyRows.value.find((row) => row.events > 0 && row.key.startsWith(String(year)))
  dayMonth.value = latest ? { year, month: Number(latest.key.slice(5, 7)) - 1 } : { year, month: 0 }
  selectedMonthKey.value = latest?.key ?? formatMonthKey(year, 0)
  selectLatestActiveDay()
}

function shiftDayMonth(delta: number) {
  const next = new Date(dayMonth.value.year, dayMonth.value.month + delta, 1)
  if (next.getFullYear() !== selectedYear.value) return
  dayMonth.value = { year: next.getFullYear(), month: next.getMonth() }
}

function selectMonth(key: string) {
  selectedMonthKey.value = key
}

function buildDayCalendar(year: number, monthIndex: number): Array<CalendarDayCell | null> {
  const first = new Date(year, monthIndex, 1)
  const start = first.getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const map = new Map(dailyRows.value.map((row) => [row.key, row]))
  const maxScore = Math.max(...dailyRows.value.map(activityScore), 1)
  const cells: Array<CalendarDayCell | null> = []
  for (let i = 0; i < start; i += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = formatKey(new Date(year, monthIndex, day), 'day')
    const row = map.get(dateKey) ?? null
    cells.push({
      key: dateKey,
      day,
      row,
      level: !row || activityScore(row) === 0 ? 0 : Math.min(4, Math.ceil((activityScore(row) / maxScore) * 4)),
    })
  }
  return cells
}

function formatMonthKey(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

function formatDateLabel(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  const date = day ? new Date(year, month - 1, day) : new Date(year, month - 1, 1)
  return date.toLocaleString(undefined, { year: 'numeric', month: 'short', ...(day ? { day: 'numeric' } : {}) })
}

function cellTitle(row: StatRow | null) {
  if (!row || row.events === 0) return ''
  return `${row.key}: ${row.events} events, ${signed(row.words)} words, ${signed(row.images)} images, ${row.created} created, ${row.updated} updated, ${row.archived} archived, ${row.restored} restored`
}

function signed(value: number) {
  return value > 0 ? `+${value}` : String(value)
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
        <span>Changed articles</span>
        <strong>{{ changedArticles }}</strong>
        <small>{{ totalEvents }} activity events</small>
      </article>
      <article>
        <PencilLine :size="20" />
        <span>Word delta</span>
        <strong>{{ totalWords.toLocaleString() }}</strong>
        <small>Immutable activity sum</small>
      </article>
      <article>
        <Image :size="20" />
        <span>Image delta</span>
        <strong>{{ totalImages.toLocaleString() }}</strong>
        <small>Immutable activity sum</small>
      </article>
    </section>

    <section class="activity-layout">
      <section class="heatmap-panel">
        <header>
          <div>
            <h2>{{ heatmapTotal }} writing days in {{ selectedYear }}</h2>
            <p>{{ totalWords.toLocaleString() }} word delta and {{ totalImages.toLocaleString() }} image delta this year.</p>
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
                :class="{ selected: selectedDayKey === day.dateKey }"
                :data-level="day.level"
                role="button"
                tabindex="0"
                :aria-label="dayTitle(day)"
                @click="selectDay(day)"
                @focus="selectDay(day)"
                @mouseenter="selectDay(day)"
                @keydown.enter.prevent="selectDay(day)"
              ></span>
            </div>
          </div>
        </div>
        <aside v-if="selectedDay" class="activity-detail">
          <div>
            <span>Selected day</span>
            <strong>{{ selectedDay.dateKey }}</strong>
          </div>
          <dl>
            <div><dt>Events</dt><dd>{{ selectedDay.events }}</dd></div>
            <div><dt>Words</dt><dd>{{ signed(selectedDay.words) }}</dd></div>
            <div><dt>Images</dt><dd>{{ signed(selectedDay.images) }}</dd></div>
            <div><dt>Created</dt><dd>{{ selectedDay.created }}</dd></div>
            <div><dt>Updated</dt><dd>{{ selectedDay.updated }}</dd></div>
            <div><dt>Archived</dt><dd>{{ selectedDay.archived }}</dd></div>
            <div><dt>Restored</dt><dd>{{ selectedDay.restored }}</dd></div>
          </dl>
        </aside>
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
      <div class="panel">
        <header class="panel-head">
          <h2>By day</h2>
          <div class="cal-nav">
            <button type="button" title="Previous month" @click="shiftDayMonth(-1)"><ChevronLeft :size="16" /></button>
            <span>{{ dayMonthLabel }}</span>
            <button type="button" title="Next month" @click="shiftDayMonth(1)"><ChevronRight :size="16" /></button>
          </div>
        </header>
        <div class="cal-split">
          <div class="calendar">
            <div class="weekdays">
              <span v-for="label in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']" :key="label">{{ label }}</span>
            </div>
            <div class="day-grid">
              <template v-for="(cell, index) in dayCalendarCells" :key="index">
                <span v-if="cell === null" class="cal-cell"></span>
                <button
                  v-else
                  type="button"
                  class="day-cell"
                  :class="{ selected: selectedDayKey === cell.key }"
                  :data-level="cell.level"
                  :title="cellTitle(cell.row)"
                  @click="selectedDayKey = cell.key"
                >
                  <i>{{ cell.day }}</i>
                  <b v-if="cell.row && cell.row.words !== 0">{{ signed(cell.row.words) }}</b>
                  <b v-else-if="cell.row && cell.row.images !== 0">{{ signed(cell.row.images) }} img</b>
                  <b v-else-if="cell.row">{{ cell.row.events }} ev</b>
                </button>
              </template>
            </div>
          </div>
          <div class="list">
            <p v-if="dayListRows.length === 0" class="list-empty">No writing days this month.</p>
            <button
              v-for="row in dayListRows"
              :key="row.key"
              type="button"
              class="list-row"
              :class="{ selected: selectedDayKey === row.key }"
              @click="selectedDayKey = row.key"
            >
              <span class="list-main">
                <strong>{{ formatDateLabel(row.key) }}</strong>
                <small>{{ row.events }} events · {{ row.articles }} articles</small>
              </span>
              <span class="list-metrics">
                <i class="words">{{ signed(row.words) }}</i>
                <i class="images">{{ signed(row.images) }}</i>
              </span>
            </button>
          </div>
        </div>
      </div>

      <div class="panel">
        <header class="panel-head">
          <h2>By month</h2>
        </header>
        <div class="cal-split">
          <div class="month-grid">
            <button
              v-for="cell in monthCells"
              :key="cell.key"
              type="button"
              class="month-cell"
              :class="{ selected: selectedMonthKey === cell.key }"
              :data-level="cell.level"
              :title="cellTitle(cell.row)"
              @click="selectMonth(cell.key)"
            >
              <strong>{{ cell.label }}</strong>
              <span v-if="cell.row" class="month-metrics">
                <i>{{ cell.row.events }} events</i>
                <i class="words">{{ signed(cell.row.words) }} words</i>
                <i class="images">{{ signed(cell.row.images) }} imgs</i>
              </span>
            </button>
          </div>
          <div class="list">
            <p v-if="monthListRows.length === 0" class="list-empty">No writing months this year.</p>
            <button
              v-for="row in monthListRows"
              :key="row.key"
              type="button"
              class="list-row"
              :class="{ selected: selectedMonthKey === row.key }"
              @click="selectMonth(row.key)"
            >
              <span class="list-main">
                <strong>{{ formatDateLabel(row.key) }}</strong>
                <small>{{ row.events }} events · {{ row.articles }} articles</small>
              </span>
              <span class="list-metrics">
                <i class="words">{{ signed(row.words) }}</i>
                <i class="images">{{ signed(row.images) }}</i>
              </span>
            </button>
          </div>
        </div>
      </div>

      <div class="panel">
        <header class="panel-head">
          <h2>By year</h2>
        </header>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Year</th><th>Events</th><th>Articles</th><th>Created</th><th>Archived</th><th>Words</th><th>Images</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in yearlyRows" :key="row.key">
                <td data-label="Year">{{ row.key }}</td><td data-label="Events">{{ row.events }}</td><td data-label="Articles">{{ row.articles }}</td><td data-label="Created">{{ row.created }}</td><td data-label="Archived">{{ row.archived }}</td><td data-label="Words">{{ row.words }}</td><td data-label="Images">{{ row.images }}</td>
              </tr>
            </tbody>
          </table>
        </div>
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

.day {
  cursor: pointer;
}

.day:focus-visible,
.day.selected {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.activity-detail {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 16px;
  margin-top: 16px;
  border-top: 1px solid var(--border);
  padding-top: 16px;
}

.activity-detail span,
.activity-detail dt {
  color: var(--muted);
  font-size: 12px;
}

.activity-detail strong {
  display: block;
  margin-top: 3px;
  font-size: 18px;
}

.activity-detail dl {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
}

.activity-detail div {
  min-width: 0;
}

.activity-detail dd {
  margin: 3px 0 0;
  font-weight: 700;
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
  gap: 18px;
}

.panel {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 22px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.panel-head h2 {
  font-size: 20px;
}

.cal-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cal-nav button {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  padding: 0;
}

.cal-nav span {
  min-width: 128px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 650;
  text-align: center;
}

.cal-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
  gap: 18px;
  align-items: start;
  min-width: 0;
}

.calendar,
.month-grid {
  min-width: 0;
}

.weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 11px;
  text-align: center;
}

.day-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}

.cal-cell,
.day-cell {
  min-height: 56px;
}

.cal-cell {
  border: 0;
  background: transparent;
}

.day-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  padding: 4px;
}

.day-cell i {
  font-style: normal;
  font-size: 13px;
  font-weight: 750;
}

.day-cell b {
  max-width: 100%;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.day-cell[data-level='1'],
.month-cell[data-level='1'] {
  background: #b8e6c7;
}

.day-cell[data-level='2'],
.month-cell[data-level='2'] {
  background: #6dca8a;
}

.day-cell[data-level='3'],
.month-cell[data-level='3'] {
  background: #2fa35a;
}

.day-cell[data-level='4'],
.month-cell[data-level='4'] {
  background: #176c38;
  color: #fff;
}

.day-cell[data-level='4'] b,
.month-cell[data-level='4'] .month-metrics i {
  color: #fff;
}

.month-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.month-cell {
  display: grid;
  min-height: 86px;
  align-content: center;
  justify-items: center;
  gap: 6px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 10px;
  text-align: center;
}

.month-cell strong {
  font-size: 13px;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.month-metrics {
  display: grid;
  gap: 2px;
  color: var(--muted);
  font-size: 11px;
}

.month-metrics .words {
  color: var(--accent);
  font-weight: 750;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 340px;
  overflow: auto;
  padding-right: 4px;
}

.day-cell.selected,
.month-cell.selected,
.list-row.selected {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.list-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 10px 12px;
  text-align: left;
}

.list-row.selected {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.list-main {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.list-main strong {
  overflow: hidden;
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-main small {
  color: var(--muted);
  font-size: 12px;
}

.list-metrics {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
}

.list-metrics i {
  font-style: normal;
  font-size: 13px;
  font-weight: 700;
}

.list-metrics .words {
  color: var(--accent);
}

.list-metrics .images {
  color: var(--muted);
}

.list-empty {
  margin: 0;
  color: var(--muted);
  padding: 18px;
  text-align: center;
}

.table-wrap {
  overflow-x: auto;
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

@media (max-width: 760px) {
  .cal-split {
    grid-template-columns: 1fr;
  }

  .cal-cell,
  .day-cell {
    min-height: 44px;
  }

  .list {
    max-height: none;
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

  .activity-detail {
    grid-template-columns: 1fr;
  }

  .activity-detail dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .grid {
    gap: 12px;
  }

  .panel {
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
