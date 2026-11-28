import { createClient } from '@supabase/supabase-js'

// Supabase publishable keys are designed for browser use.
// Row Level Security protects customer records; never put a service-role key here.
const projectUrl = import.meta.env.VITE_SUPABASE_URL || 'https://exbetrwdrbixcsytjice.supabase.co'
const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_WbHuTI7l7GyIxWti79itsg_KGpuKCof'

export const isSupabaseConfigured = Boolean(projectUrl && publishableKey)
export const supabase = isSupabaseConfigured
  ? createClient(projectUrl, publishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    })
  : null
