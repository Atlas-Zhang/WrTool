<script setup lang="ts">
import { Archive, BarChart3, FileText, LogOut, Palette } from 'lucide-vue-next'

import { signOut, user } from '@/lib/auth'
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <RouterLink class="brand" to="/">WrTool</RouterLink>
      <nav class="nav">
        <RouterLink to="/"><FileText :size="18" />Articles</RouterLink>
        <RouterLink to="/archive"><Archive :size="18" />Archive</RouterLink>
        <RouterLink to="/stats"><BarChart3 :size="18" />Stats</RouterLink>
        <RouterLink to="/settings/theme"><Palette :size="18" />Theme</RouterLink>
      </nav>
      <div class="account">
        <span>{{ user?.email }}</span>
        <button type="button" title="Sign out" @click="signOut"><LogOut :size="18" /></button>
      </div>
    </aside>
    <main class="content">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  min-height: 100vh;
  grid-template-columns: 240px minmax(0, 1fr);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  height: 100vh;
  flex-direction: column;
  gap: 24px;
  border-right: 1px solid var(--border);
  background: var(--surface);
  padding: 24px;
}

.brand {
  font-size: 24px;
  font-weight: 750;
  text-decoration: none;
}

.nav {
  display: grid;
  gap: 8px;
}

.nav a {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 6px;
  padding: 10px 12px;
  color: var(--muted);
  text-decoration: none;
}

.nav a.router-link-active {
  background: var(--surface-alt);
  color: var(--text);
}

.account {
  margin-top: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 13px;
}

.account span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account button {
  display: grid;
  height: 40px;
  place-items: center;
}

.content {
  min-width: 0;
  padding: 32px;
}

@media (max-width: 760px) {
  .shell {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: static;
    height: auto;
    padding: 16px;
  }

  .nav {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .nav a {
    justify-content: center;
    padding: 10px 6px;
  }

  .nav a svg {
    flex: none;
  }

  .nav a {
    font-size: 0;
  }

  .content {
    padding: 18px;
  }
}
</style>
