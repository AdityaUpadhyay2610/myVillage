import type { Language } from '../data'
import { formatVisitCount } from '../lib/visitsApi'

interface VisitorCounterProps {
  count: number | null
  language: Language
  variant?: 'hero' | 'footer'
}

export default function VisitorCounter({
  count,
  language,
  variant = 'hero',
}: VisitorCounterProps) {
  const isHindi = language === 'hi'
  const label = isHindi ? 'आगंतुक' : 'visitors'
  const formatted = count !== null ? formatVisitCount(count) : '…'

  return (
    <span
      className={`visitor-counter-pill visitor-${variant}`}
      aria-live="polite"
      title={
        isHindi
          ? 'गोपनीयता-सुरक्षित आगंतुक संख्या (कोई व्यक्तिगत डेटा सहेजा नहीं जाता)'
          : 'Privacy-safe visit counter (no personal data stored)'
      }
    >
      <span className="visitor-dot" aria-hidden="true" />
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      <strong>{formatted}</strong>
      <small>{label}</small>
    </span>
  )
}
