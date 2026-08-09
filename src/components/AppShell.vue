<script setup lang="ts">
import { Archive, BarChart3, FileImage, FileText, LogOut, Palette, Trash2 } from 'lucide-vue-next'

import { signOut, user } from '@/lib/auth'
</script>

<template>
  <div class="shell">
    <aside class="sidebar">
      <div class="topline">
        <RouterLink class="brand" to="/">WrTool</RouterLink>
        <button type="button" class="mobile-signout" title="Sign out" @click="signOut"><LogOut :size="18" /></button>
      </div>
      <nav class="nav">
        <RouterLink title="Articles" to="/"><FileText :size="19" /><span>Articles</span></RouterLink>
        <RouterLink title="Archive" to="/archive"><Archive :size="19" /><span>Archive</span></RouterLink>
        <RouterLink title="Trash" to="/trash"><Trash2 :size="19" /><span>Trash</span></RouterLink>
        <RouterLink title="Gallery" to="/gallery"><FileImage :size="19" /><span>Gallery</span></RouterLink>
        <RouterLink title="Stats" to="/stats"><BarChart3 :size="19" /><span>Stats</span></RouterLink>
        <RouterLink title="Theme" to="/settings/theme"><Palette :size="19" /><span>Theme</span></RouterLink>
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
  grid-template-columns: 88px minmax(0, 1fr);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  height: 100vh;
  flex-direction: column;
  gap: 28px;
  border-right: 1px solid var(--border);
  background: var(--surface);
  padding: 22px 14px;
}

.topline {
  display: grid;
  place-items: center;
}

.brand {
  width: 48px;
  overflow: hidden;
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 0;
  text-decoration: none;
  white-space: nowrap;
}

.mobile-signout {
  display: none;
}

.nav {
  display: grid;
  gap: 10px;
}

.nav a {
  position: relative;
  display: grid;
  width: 58px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--muted);
  text-decoration: none;
}

.nav a.router-link-active {
  background: var(--surface-alt);
  color: var(--text);
}

.nav span {
  position: absolute;
  left: 66px;
  z-index: 10;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--text);
  font-size: 13px;
  opacity: 0;
  padding: 7px 9px;
  pointer-events: none;
  transform: translateX(-4px);
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
  white-space: nowrap;
}

.nav a:hover span {
  opacity: 1;
  transform: translateX(0);
}

.account {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 13px;
}

.account span {
  writing-mode: vertical-rl;
  max-height: 170px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.account button {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
}

.content {
  min-width: 0;
  padding: 34px clamp(24px, 4vw, 56px);
}

@media (max-width: 760px) {
  .shell {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: sticky;
    z-index: 20;
    top: 0;
    height: 66px;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    border-right: 0;
    border-bottom: 1px solid var(--border);
    padding: 10px 14px;
  }

  .topline {
    display: flex;
    min-width: 0;
    flex: 1;
    justify-content: space-between;
  }

  .brand {
    width: auto;
    font-size: 26px;
  }

  .mobile-signout {
    display: grid;
    width: 42px;
    height: 42px;
    place-items: center;
  }

  .nav {
    position: fixed;
    right: 12px;
    bottom: 12px;
    left: 12px;
    z-index: 30;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 6px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: color-mix(in srgb, var(--surface) 94%, transparent);
    box-shadow: var(--shadow);
    padding: 6px;
    backdrop-filter: blur(14px);
  }

  .nav a {
    width: auto;
    height: 44px;
  }

  .nav span {
    display: none;
  }

  .account {
    display: none;
  }

  .content {
    padding: 24px 18px 88px;
  }
}
</style>
