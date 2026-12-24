import { getSupabaseClient } from './supabase'

const STATS_ROW_ID = 'basudewa_visits'
const SESSION_COUNTED_KEY = 'basudewa-visit-counted-v1'
const LOCAL_COUNT_KEY = 'basudewa-local-visits-v1'

export interface VisitCounterResult {
  count: number
  source: 'supabase' | 'local'
}

function readLocalCount(): number {
  try {
    const parsed = Number(localStorage.getItem(LOCAL_COUNT_KEY))
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
  } catch {
    return 0
  }
}

function writeLocalCount(count: number): void {
  try {
    localStorage.setItem(LOCAL_COUNT_KEY, String(Math.max(0, Math.floor(count))))
  } catch {
    // Ignore storage errors
  }
}

function alreadyCountedThisSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_COUNTED_KEY) === '1'
  } catch {
    return false
  }
}

function markSessionCounted(): void {
  try {
    sessionStorage.setItem(SESSION_COUNTED_KEY, '1')
  } catch {
    // Ignore storage errors
  }
}

/**
 * Privacy-preserving visitor counter:
 * - Stores NO IP address, email, fingerprint, or personal data.
 * - Counts at most once per browser tab session to prevent refresh spam.
 * - Uses an atomic rate-limited Postgres RPC (`increment_site_visits`) on Supabase,
 *   with a safe local fallback when offline or before running the SQL migration.
 */
export async function recordAndFetchVisits(): Promise<VisitCounterResult> {
  const counted = alreadyCountedThisSession()
  const supabase = getSupabaseClient()

  if (supabase && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      if (!counted) {
        const { data, error } = await supabase.rpc('increment_site_visits')
        if (!error && typeof data === 'number' && Number.isFinite(data)) {
          markSessionCounted()
          writeLocalCount(data)
          return { count: data, source: 'supabase' }
        }
      }

      const { data, error } = await supabase
        .from('site_stats')
        .select('total_visits')
        .eq('id', STATS_ROW_ID)
        .single()

      if (!error && data && typeof data.total_visits === 'number') {
        writeLocalCount(data.total_visits)
        return { count: data.total_visits, source: 'supabase' }
      }
    } catch {
      // Fall back to cached local count below
    }
  }

  let local = readLocalCount()
  if (!counted) {
    local += 1
    writeLocalCount(local)
    markSessionCounted()
  }
  return { count: local, source: 'local' }
}

export function formatVisitCount(count: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.max(0, Math.floor(count)))
}
