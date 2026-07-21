<script setup lang="ts">
import { Github } from 'lucide-vue-next'

import { signIn } from '@/lib/auth'

const login = async (provider: 'github' | 'google') => {
  await signIn(provider)
}
</script>

<template>
  <main class="login">
    <section class="panel">
      <h1>WrTool</h1>
      <p>Private notes, drafts, versions, and writing statistics.</p>
      <div class="actions">
        <button type="button" @click="login('github')"><Github :size="18" />Continue with GitHub</button>
        <button type="button" @click="login('google')"><span class="g">G</span>Continue with Google</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login {
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 24px;
}

.panel {
  width: min(420px, 100%);
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 28px;
}

h1 {
  margin: 0;
  font-size: 36px;
}

p {
  margin: 10px 0 24px;
  color: var(--muted);
}

.actions {
  display: grid;
  gap: 10px;
}

button {
  display: flex;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.g {
  font-weight: 800;
}
</style>
