import { getSupabaseClient } from './supabase'

const STATS_ROW_ID = 'basudewa_visits'
const DEVICE_COUNTED_KEY = 'basudewa-visit-counted-v2'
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

function alreadyCountedOnDevice(): boolean {
  try {
    return localStorage.getItem(DEVICE_COUNTED_KEY) === '1'
  } catch {
    return false
  }
}

function markDeviceCounted(): void {
  try {
    localStorage.setItem(DEVICE_COUNTED_KEY, '1')
  } catch {
    // Ignore storage errors
  }
}

/**
 * Unique-IP, privacy-preserving visitor counter:
 * - On Supabase, `increment_site_visits()` reads the caller's IP from server headers,
 *   stores only an irreversible SHA-256 hash inside a locked-down table (`visitor_hashes`),
 *   and increments `total_visits` ONLY if that IP has never visited before.
 * - Even if a visitor opens incognito tabs or clears localStorage, the same IP is NOT recounted.
 * - Raw IP addresses are never stored, logged, or returned to any client.
 */
export async function recordAndFetchVisits(): Promise<VisitCounterResult> {
  const deviceCounted = alreadyCountedOnDevice()
  const supabase = getSupabaseClient()

  if (supabase && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      // Server checks unique IP hash — safe to call even if storage was cleared
      const { data, error } = deviceCounted
        ? await supabase
            .from('site_stats')
            .select('total_visits')
            .eq('id', STATS_ROW_ID)
            .single()
            .then((res) => ({ data: res.data?.total_visits, error: res.error }))
        : await supabase.rpc('increment_site_visits')

      if (!error && typeof data === 'number' && Number.isFinite(data)) {
        markDeviceCounted()
        writeLocalCount(data)
        return { count: data, source: 'supabase' }
      }
    } catch {
      // Fall back to cached local count below
    }
  }

  let local = readLocalCount()
  if (!deviceCounted) {
    local += 1
    writeLocalCount(local)
    markDeviceCounted()
  }
  return { count: local, source: 'local' }
}

export function formatVisitCount(count: number): string {
  return new Intl.NumberFormat('en-IN').format(Math.max(0, Math.floor(count)))
}
