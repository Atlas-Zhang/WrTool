<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'

import AppShell from '@/components/AppShell.vue'
import { user } from '@/lib/auth'
import { applyTheme, defaultTheme, getTheme, saveTheme } from '@/lib/theme'

const saved = ref('Loaded')
const theme = reactive({ ...defaultTheme })
let saveTimer: number | undefined

onMounted(async () => {
  if (!user.value) return
  const existing = await getTheme(user.value.id)
  Object.assign(theme, existing ?? defaultTheme)
  applyTheme(theme)
})

watch(
  theme,
  () => {
    applyTheme(theme)
    saved.value = 'Theme changed'
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(async () => {
      if (!user.value) return
      saved.value = 'Saving...'
      await saveTheme(user.value.id, theme)
      saved.value = 'Saved'
    }, 700)
  },
  { deep: true },
)
</script>

<template>
  <AppShell>
    <header class="header">
      <h1>Theme</h1>
      <p>{{ saved }}</p>
    </header>

    <section class="settings">
      <label>
        Mode
        <select v-model="theme.mode">
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="reader">Reader</option>
        </select>
      </label>
      <label>
        Accent
        <input v-model="theme.accent" type="color" />
      </label>
      <label>
        Font
        <select v-model="theme.font_family">
          <option value='Georgia, "Times New Roman", serif'>Serif</option>
          <option value='Inter, ui-sans-serif, system-ui, sans-serif'>Sans</option>
          <option value='"SFMono-Regular", Consolas, monospace'>Mono</option>
        </select>
      </label>
      <label>
        Font size
        <input v-model.number="theme.font_size" type="range" min="15" max="24" />
      </label>
      <label>
        Reading width
        <input v-model.number="theme.reading_width" type="range" min="560" max="980" step="20" />
      </label>
      <label class="wide">
        Markdown CSS
        <textarea
          v-model="theme.markdown_css"
          spellcheck="false"
          placeholder="h1 { font-size: 2rem; }\np { line-height: 1.9; }\nimg { display: block; margin: 1rem auto; max-width: 80%; }"
        ></textarea>
      </label>
    </section>

    <article class="preview markdown-scope">
      <h2>Preview</h2>
      <p>The editor uses these values for writing and reading. Settings are stored per account.</p>
      <img alt="Preview" src="https://placehold.co/640x260/eee9de/287a6a?text=Markdown+image" />
    </article>
  </AppShell>
</template>

<style scoped>
.header {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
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

p {
  color: var(--muted);
}

.settings {
  display: grid;
  max-width: 980px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0 auto;
}

label {
  display: grid;
  gap: 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 18px;
  color: var(--muted);
}

label.wide {
  grid-column: 1 / -1;
}

select,
input[type='range'],
textarea {
  width: 100%;
}

textarea {
  min-height: 180px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  outline: none;
  padding: 12px;
  resize: vertical;
}

input[type='color'] {
  width: 64px;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: transparent;
}

.preview {
  max-width: var(--reading-width);
  margin: 24px auto 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-family: var(--reading-font);
  font-size: var(--reading-size);
  line-height: 1.7;
  padding: 24px;
}

.preview h2 {
  margin-bottom: 8px;
}

.preview img {
  max-width: 100%;
  height: auto;
}

@media (max-width: 760px) {
  .settings {
    grid-template-columns: 1fr;
  }
}
</style>
