import type { Session, User } from '@supabase/supabase-js'
import { computed, ref } from 'vue'

import { supabase } from './supabase'

const session = ref<Session | null>(null)
const initialized = ref(false)

export const user = computed<User | null>(() => session.value?.user ?? null)
export const isAuthenticated = computed(() => Boolean(user.value))
export const authReady = computed(() => initialized.value)

export async function initializeAuth() {
  const { data } = await supabase.auth.getSession()
  session.value = data.session
  initialized.value = true

  supabase.auth.onAuthStateChange((_event, nextSession) => {
    session.value = nextSession
  })
}

export async function signIn(provider: 'github' | 'google') {
  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  })
  if (error) throw error
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
