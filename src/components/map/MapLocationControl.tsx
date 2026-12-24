import type { Language, UserLocation } from '../../data'
import { formatDistance, haversineMetres } from '../../lib/geo'

interface MapLocationControlProps {
  language: Language
  tracking: boolean
  location: UserLocation | null
  error: string | null
  villageCenter: [number, number] // [lon, lat]
  onToggleTrack: () => void
  onRecenter: () => void
}

export default function MapLocationControl({
  language,
  tracking,
  location,
  error,
  villageCenter,
  onToggleTrack,
  onRecenter,
}: MapLocationControlProps) {
  const isHindi = language === 'hi'
  const distanceFromVillage = location
    ? formatDistance(haversineMetres(location.lat, location.lon, villageCenter[1], villageCenter[0]))
    : null

  return (
    <div className="sat-location-control">
      <button
        type="button"
        className={`sat-ctrl-btn sat-gps-btn${tracking ? ' gps-active' : ''}`}
        onClick={location && tracking ? onRecenter : onToggleTrack}
        title={isHindi ? 'मेरी लाइव स्थिति' : 'My live location'}
        aria-label={isHindi ? 'मेरी लाइव स्थिति' : 'My live location'}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
        </svg>
      </button>

      {tracking && location && (
        <div className="sat-gps-pill" role="status">
          <i />
          <span>
            ±{Math.round(location.accuracy)} m ·{' '}
            {isHindi ? `गाँव से ${distanceFromVillage}` : `${distanceFromVillage} from centre`}
          </span>
          <button
            type="button"
            onClick={onToggleTrack}
            title={isHindi ? 'ट्रैकिंग बंद करें' : 'Stop tracking'}
            aria-label={isHindi ? 'ट्रैकिंग बंद करें' : 'Stop tracking'}
          >
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="sat-gps-pill gps-error" role="alert">
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
