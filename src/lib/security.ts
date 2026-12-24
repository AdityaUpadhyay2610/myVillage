/**
 * Client-side security utilities for input sanitization, safe URL handling,
 * rate limiting (anti-spam/flood), and safe error formatting (no data leaks).
 */

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,120}$/

/**
 * Removes control characters and trims whitespace before storing or rendering text.
 * Note: React JSX and parameterized Supabase PostgREST queries already prevent
 * XSS and SQL injection; this adds defense-in-depth against dirty/oversized payloads.
 */
export function sanitizeText(value: string | null | undefined, maxLength: number): string {
  if (!value) return ''
  // Remove non-printable ASCII control chars except basic newline/tab
  const cleaned = value.replace(/[^\P{C}\n\t]/gu, '').trim()
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned
}

/**
 * Ensures record IDs used in DB keys or storage paths contain only safe characters.
 */
export function sanitizeRecordId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
  return SAFE_ID_PATTERN.test(cleaned) ? cleaned : `item_${Date.now()}`
}

/**
 * Blocks javascript:, vbscript:, and unexpected URI schemes on external links.
 */
export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl, window.location.origin)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}

/**
 * Allows only safe image URLs (https/http, blob, local relative path, or data:image/*).
 */
export function sanitizeImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null
  const trimmed = rawUrl.trim()
  if (trimmed.startsWith('/')) return trimmed
  if (trimmed.startsWith('blob:')) return trimmed
  if (/^data:image\/(jpeg|png|webp|svg\+xml);base64,/i.test(trimmed)) return trimmed
  return sanitizeExternalUrl(trimmed)
}

/**
 * Hides internal database errors / stack details from end users while returning
 * clear, actionable messages.
 */
export function toSafeErrorMessage(error: unknown, fallback: string): string {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  if (/rate limit|too many|wait/i.test(msg)) return msg
  if (/5(\.00)?\s*mb|2(\.00)?\s*mb|file size|exceeded/i.test(msg)) return msg
  if (/jpeg|png|webp|mime/i.test(msg)) return 'Only JPEG, PNG, or WebP images are allowed.'
  if (/permission|row-level security|rls/i.test(msg)) {
    return 'Action blocked by security policy. Please check database permissions.'
  }
  if (/network|fetch|timeout|offline/i.test(msg)) {
    return 'Network unavailable. Please try again when you are online.'
  }
  return fallback
}

const RATE_BUCKET_PREFIX = 'basudewa-rl-'

interface RateLimitOptions {
  key: string
  maxAttempts: number
  windowMs: number
}

/**
 * Lightweight sliding-window rate limiter stored in sessionStorage to curb
 * accidental double-submits, spam writes, and rapid API flooding per visitor.
 * (Pair with Vercel/Cloudflare WAF for true edge DDoS protection.)
 */
export function checkRateLimit({ key, maxAttempts, windowMs }: RateLimitOptions): {
  allowed: boolean
  retryAfterSeconds: number
} {
  const storageKey = `${RATE_BUCKET_PREFIX}${key}`
  const now = Date.now()

  try {
    const raw = sessionStorage.getItem(storageKey)
    const timestamps: number[] = raw ? (JSON.parse(raw) as number[]) : []
    const recent = timestamps.filter((ts) => Number.isFinite(ts) && now - ts < windowMs)

    if (recent.length >= maxAttempts) {
      const oldest = Math.min(...recent)
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))
      return { allowed: false, retryAfterSeconds }
    }

    recent.push(now)
    sessionStorage.setItem(storageKey, JSON.stringify(recent))
    return { allowed: true, retryAfterSeconds: 0 }
  } catch {
    return { allowed: true, retryAfterSeconds: 0 }
  }
}

export function assertRateLimit(options: RateLimitOptions, actionLabel: string): void {
  const result = checkRateLimit(options)
  if (!result.allowed) {
    throw new Error(
      `Too many ${actionLabel} requests. Please wait ${result.retryAfterSeconds}s and try again.`,
    )
  }
}
