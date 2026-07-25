<script setup lang="ts">
import { Camera, ImagePlus, Trash2 } from 'lucide-vue-next'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import AppShell from '@/components/AppShell.vue'
import { deleteUnlinkedImage, listGalleryImages, uploadStandaloneImage } from '@/lib/articles'
import { user } from '@/lib/auth'
import type { GalleryImage } from '@/lib/types'

const images = ref<GalleryImage[]>([])
const selected = ref<GalleryImage | null>(null)
const uploading = ref(false)
const status = ref('')
const selectedMonth = ref(0)

const months = computed(() => {
  const keys = new Set(images.value.map((image) => monthKey(image.created_at)))
  return ['All', ...[...keys].sort((a, b) => b.localeCompare(a))]
})

const visibleImages = computed(() => {
  const month = months.value[selectedMonth.value]
  if (!month || month === 'All') return images.value
  return images.value.filter((image) => monthKey(image.created_at) === month)
})

const groupedImages = computed(() => {
  const groups = new Map<string, GalleryImage[]>()
  for (const image of visibleImages.value) {
    const key = new Date(image.created_at).toLocaleDateString()
    groups.set(key, [...(groups.get(key) ?? []), image])
  }
  return [...groups.entries()]
})

onMounted(refresh)

async function refresh() {
  images.value = await listGalleryImages()
  selectedMonth.value = Math.min(selectedMonth.value, Math.max(months.value.length - 1, 0))
}

async function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  if (!files.length || !user.value) return

  uploading.value = true
  status.value = `Uploading ${files.length} image${files.length > 1 ? 's' : ''}...`
  for (const file of files) await uploadStandaloneImage(file, user.value.id)
  input.value = ''
  await refresh()
  status.value = 'Uploaded'
  uploading.value = false
}

async function remove(image: GalleryImage) {
  if (image.articles.length > 0) return
  await deleteUnlinkedImage(image)
  if (selected.value?.id === image.id) selected.value = null
  await refresh()
}

function monthKey(value: string) {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}
</script>

<template>
  <AppShell>
    <header class="header">
      <div>
        <h1>Gallery</h1>
        <p>{{ images.length }} images · {{ visibleImages.length }} shown</p>
      </div>
      <div class="actions">
        <label>
          <ImagePlus :size="17" />
          Upload
          <input type="file" accept="image/*" multiple :disabled="uploading" @change="upload" />
        </label>
        <label>
          <Camera :size="17" />
          Camera
          <input type="file" accept="image/*" capture="environment" :disabled="uploading" @change="upload" />
        </label>
      </div>
    </header>

    <p v-if="status" class="status">{{ status }}</p>

    <section class="layout">
      <main class="gallery">
        <section v-for="[day, rows] in groupedImages" :key="day" class="day-group">
          <h2>{{ day }}</h2>
          <div class="grid">
            <button v-for="image in rows" :key="image.id" type="button" class="thumb" @click="selected = image">
              <img :src="image.public_url" :alt="image.alt_text" loading="lazy" />
              <span>{{ new Date(image.created_at).toLocaleTimeString() }}</span>
            </button>
          </div>
        </section>
        <div v-if="!visibleImages.length" class="empty">No images in this period.</div>
      </main>

      <aside class="timeline">
        <span>{{ months[selectedMonth] ?? 'All' }}</span>
        <input v-model.number="selectedMonth" type="range" min="0" :max="Math.max(months.length - 1, 0)" step="1" />
        <div class="ticks">
          <small>{{ months[0] }}</small>
          <small>{{ months[months.length - 1] }}</small>
        </div>
      </aside>
    </section>

    <div v-if="selected" class="modal" @click.self="selected = null">
      <article>
        <img :src="selected.public_url" :alt="selected.alt_text" />
        <section class="detail">
          <h2>{{ selected.alt_text || 'Untitled image' }}</h2>
          <p>{{ new Date(selected.created_at).toLocaleString() }}</p>
          <div v-if="selected.articles.length" class="links">
            <RouterLink v-for="linked in selected.articles" :key="linked.id" :to="`/articles/${linked.id}`">
              {{ linked.title || 'Untitled' }}
            </RouterLink>
          </div>
          <p v-else>No article links.</p>
          <button v-if="selected.articles.length === 0" type="button" class="danger" @click="remove(selected)">
            <Trash2 :size="16" />
            Delete
          </button>
        </section>
      </article>
    </div>
  </AppShell>
</template>

<style scoped>
.header,
.layout {
  max-width: 1120px;
  margin: 0 auto;
}

.header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 18px;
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
.status,
.timeline,
.thumb span {
  color: var(--muted);
}

.actions {
  display: flex;
  gap: 8px;
}

.actions label,
.danger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  cursor: pointer;
  padding: 10px 12px;
}

.actions input {
  display: none;
}

.status {
  max-width: 1120px;
  margin: 0 auto 12px;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px;
  gap: 20px;
}

.day-group {
  margin-bottom: 28px;
}

.day-group h2 {
  margin-bottom: 12px;
  font-size: 20px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 12px;
}

.thumb {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 0;
  text-align: left;
}

.thumb img {
  display: block;
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}

.thumb span {
  display: block;
  padding: 8px 10px;
  font-size: 12px;
}

.timeline {
  position: sticky;
  top: 24px;
  display: grid;
  align-content: start;
  gap: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 14px 12px;
  text-align: center;
}

.timeline input {
  height: 260px;
  writing-mode: vertical-lr;
  direction: rtl;
}

.ticks {
  display: grid;
  gap: 8px;
}

.empty {
  border: 1px dashed var(--border);
  border-radius: 8px;
  color: var(--muted);
  padding: 44px;
  text-align: center;
}

.modal {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 42%);
  padding: 24px;
}

.modal article {
  display: grid;
  width: min(980px, 100%);
  max-height: min(760px, 90vh);
  grid-template-columns: minmax(0, 1fr) 280px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--surface);
}

.modal img {
  width: 100%;
  height: 100%;
  min-height: 420px;
  object-fit: contain;
  background: var(--surface-alt);
}

.detail {
  display: grid;
  align-content: start;
  gap: 14px;
  border-left: 1px solid var(--border);
  padding: 20px;
}

.links {
  display: grid;
  gap: 8px;
}

.links a {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 9px 10px;
  text-decoration: none;
}

.danger {
  justify-content: center;
  color: var(--danger);
}

@media (max-width: 760px) {
  .header {
    display: grid;
  }

  .actions {
    overflow-x: auto;
  }

  .layout {
    grid-template-columns: 1fr;
  }

  .timeline {
    position: static;
    order: -1;
    text-align: left;
  }

  .timeline input {
    width: 100%;
    height: auto;
    writing-mode: horizontal-tb;
    direction: ltr;
  }

  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .modal article {
    grid-template-columns: 1fr;
  }

  .modal img {
    min-height: 260px;
    max-height: 52vh;
  }

  .detail {
    border-left: 0;
    border-top: 1px solid var(--border);
  }
}
</style>
