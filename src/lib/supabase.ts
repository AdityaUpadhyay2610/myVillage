import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
) as string | undefined

export const HOUSE_IMAGES_BUCKET = 'house-images'
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB (5,242,880 bytes)

export const PEOPLE_IMAGES_BUCKET = 'people-images'
export const MAX_PEOPLE_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB (2,097,152 bytes)

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseKey &&
  !supabaseUrl.includes('YOUR_PROJECT_REF'),
)

let client: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseKey) return null
  if (!client) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  }
  return client
}
