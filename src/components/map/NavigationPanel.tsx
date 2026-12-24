import { useEffect, useState } from 'react'
import type {
  ActiveRoute,
  HouseRecord,
  Language,
  RoutePoint,
  TravelMode,
  UserLocation,
  VillageLandmark,
} from '../../data'
import {
  BASUDEWA_DESTINATION,
  buildGoogleMapsDirectionsUrl,
  formatRouteDistance,
  formatRouteDuration,
  INDIA_START_PRESETS,
  searchIndiaPlaces,
} from '../../lib/routingApi'

interface NavigationPanelProps {
  language: Language
  landmarks: VillageLandmark[]
  savedHouses: HouseRecord[]
  userLocation: UserLocation | null
  gpsLoading: boolean
  origin: RoutePoint | null
  destination: RoutePoint
  travelMode: TravelMode
  activeRoute: ActiveRoute | null
  loadingRoute: boolean
  error: string | null
  onSelectOrigin: (point: RoutePoint) => void
  onRequestGpsOrigin: () => void
  onSelectDestination: (point: RoutePoint) => void
  onChangeMode: (mode: TravelMode) => void
  onFitRoute: () => void
  onClearRoute: () => void
  onClose: () => void
}

export default function NavigationPanel({
  language,
  landmarks,
  savedHouses,
  userLocation,
  gpsLoading,
  origin,
  destination,
  travelMode,
  activeRoute,
  loadingRoute,
  error,
  onSelectOrigin,
  onRequestGpsOrigin,
  onSelectDestination,
  onChangeMode,
  onFitRoute,
  onClearRoute,
  onClose,
}: NavigationPanelProps) {
  const isHindi = language === 'hi'
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<RoutePoint[]>([])
  const [searching, setSearching] = useState(false)
  const [showSteps, setShowSteps] = useState(false)

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) return
    const timer = window.setTimeout(() => {
      setSearching(true)
      void searchIndiaPlaces(trimmed)
        .then((items) => setResults(items))
        .catch(() => setResults([]))
        .finally(() => setSearching(false))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [query])

  const destinationOptions: RoutePoint[] = [
    BASUDEWA_DESTINATION,
    ...landmarks
      .filter((l) => l.id !== 'basudewa')
      .map((l) => ({
        lat: l.lat,
        lon: l.lon,
        label: isHindi ? `${l.name.hi} (${l.name.en})` : l.name.en,
      })),
    ...savedHouses.map((h) => ({
      lat: h.lat,
      lon: h.lon,
      label: isHindi ? h.familyNameHi || h.familyName : h.familyName,
    })),
  ]

  const currentDestValue = `${destination.lat.toFixed(6)},${destination.lon.toFixed(6)}`

  const googleMapsUrl = buildGoogleMapsDirectionsUrl(origin, destination, travelMode)

  const handleUsePreset = (preset: RoutePoint) => {
    setQuery('')
    setResults([])
    onSelectOrigin(preset)
  }

  return (
    <aside
      className="nav-panel"
      role="dialog"
      aria-modal="false"
      aria-labelledby="nav-panel-title"
    >
      <div className="nav-panel-header">
        <div>
          <p className="panel-kicker">
            {isHindi ? 'भारत भर से मार्गदर्शक' : 'ALL-INDIA NAVIGATION'}
          </p>
          <h2 id="nav-panel-title">
            {isHindi ? 'बसुदेवा पहुँचें' : 'Directions to Basudewa'}
          </h2>
        </div>
        <button
          type="button"
          className="panel-close-btn"
          onClick={onClose}
          aria-label={isHindi ? 'बंद करें' : 'Close navigation'}
        >
          ×
        </button>
      </div>

      {/* Origin (Start point) */}
      <div className="nav-field-block">
        <span className="nav-field-label">
          <i className="nav-dot-origin" />
          {isHindi ? 'प्रस्थान स्थान (From)' : 'Starting point (From)'}
        </span>

        <button
          type="button"
          className={`nav-gps-trigger${userLocation ? ' has-gps' : ''}`}
          onClick={onRequestGpsOrigin}
          disabled={gpsLoading}
        >
          <span>{gpsLoading ? '⏳' : '◎'}</span>
          <span>
            {gpsLoading
              ? isHindi ? 'आपकी स्थिति खोज रहे हैं…' : 'Finding your live GPS…'
              : userLocation
                ? isHindi ? 'मेरी लाइव GPS स्थिति उपयोग करें' : 'Use my live GPS location'
                : isHindi ? 'मेरी वर्तमान लोकेशन (GPS)' : 'Use my current GPS location'}
          </span>
        </button>

        <div className="nav-search-wrap">
          <input
            type="text"
            value={query}
            onChange={(e) => {
              const next = e.target.value
              setQuery(next)
              if (next.trim().length < 2) setResults([])
            }}
            placeholder={
              isHindi
                ? 'भारत का कोई भी शहर / स्थान खोजें…'
                : 'Search any city, town, or place in India…'
            }
            aria-label={isHindi ? 'प्रस्थान शहर खोजें' : 'Search starting location in India'}
          />
          {searching && <span className="nav-search-spinner">…</span>}
        </div>

        {results.length > 0 && (
          <ul className="nav-search-results" role="listbox">
            {results.map((item, idx) => (
              <li key={`${item.lat}-${item.lon}-${idx}`}>
                <button type="button" onClick={() => handleUsePreset(item)}>
                  <span>⌖</span>
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {origin && (
          <p className="nav-selected-chip">
            <strong>{isHindi ? 'चुना गया:' : 'From:'}</strong> {origin.label}
          </p>
        )}

        <div className="nav-presets">
          {INDIA_START_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={origin?.label === preset.label ? 'active' : ''}
              onClick={() => handleUsePreset(preset)}
            >
              {isHindi ? preset.hi : preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Destination */}
      <div className="nav-field-block">
        <label className="nav-field-label" htmlFor="nav-dest-select">
          <i className="nav-dot-dest" />
          {isHindi ? 'गंतव्य स्थान (To)' : 'Destination (To)'}
        </label>
        <select
          id="nav-dest-select"
          className="nav-dest-select"
          value={currentDestValue}
          onChange={(e) => {
            const found = destinationOptions.find(
              (opt) => `${opt.lat.toFixed(6)},${opt.lon.toFixed(6)}` === e.target.value,
            )
            if (found) onSelectDestination(found)
          }}
        >
          {destinationOptions.map((opt) => {
            const val = `${opt.lat.toFixed(6)},${opt.lon.toFixed(6)}`
            return (
              <option key={`${val}-${opt.label}`} value={val}>
                {opt.label}
              </option>
            )
          })}
        </select>
      </div>

      {/* Travel Mode */}
      <div className="nav-mode-row" role="radiogroup" aria-label={isHindi ? 'यात्रा का माध्यम' : 'Travel mode'}>
        {(
          [
            { value: 'driving', icon: '🚗', en: 'Car', hi: 'कार' },
            { value: 'bike', icon: '🏍', en: 'Bike', hi: 'बाइक' },
            { value: 'foot', icon: '🚶', en: 'Walk', hi: 'पैदल' },
          ] as const
        ).map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={travelMode === m.value}
            className={travelMode === m.value ? 'active' : ''}
            onClick={() => onChangeMode(m.value)}
          >
            <span aria-hidden="true">{m.icon}</span>
            <span>{isHindi ? m.hi : m.en}</span>
          </button>
        ))}
      </div>

      {loadingRoute && (
        <div className="nav-status-box">
          {isHindi ? 'सड़क मार्ग खोज रहे हैं…' : 'Calculating road route across India…'}
        </div>
      )}

      {error && <p className="editor-error">{error}</p>}

      {activeRoute && !loadingRoute && (
        <div className="nav-summary-card">
          <div className="nav-summary-stats">
            <div>
              <strong>{formatRouteDistance(activeRoute.distanceMetres)}</strong>
              <small>{isHindi ? 'दूरी' : 'Distance'}</small>
            </div>
            <div>
              <strong>{formatRouteDuration(activeRoute.durationSeconds, isHindi)}</strong>
              <small>{isHindi ? 'अनुमानित समय' : 'Est. time'}</small>
            </div>
          </div>

          {activeRoute.isFallback && (
            <p className="nav-fallback-note">
              {isHindi
                ? 'सीधी हवाई दूरी दिखाई जा रही है (ऑफ़लाइन / मार्ग सर्वर अनुपलब्ध)।'
                : 'Showing straight-line distance (offline or routing server busy).'}
            </p>
          )}

          <div className="nav-summary-actions">
            <button type="button" className="nav-fit-btn" onClick={onFitRoute}>
              ⤢ {isHindi ? 'पूरा मार्ग' : 'Fit route'}
            </button>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-gmaps-btn"
            >
              {isHindi ? 'Google Maps ↗' : 'Voice GPS ↗'}
            </a>
            <button type="button" className="nav-clear-btn" onClick={onClearRoute}>
              {isHindi ? 'हटाएँ' : 'Clear'}
            </button>
          </div>

          {activeRoute.steps.length > 0 && (
            <div className="nav-steps-wrap">
              <button
                type="button"
                className="nav-steps-toggle"
                onClick={() => setShowSteps((v) => !v)}
              >
                <span>
                  {isHindi
                    ? `मोड़-दर-मोड़ दिशाएँ (${activeRoute.steps.length})`
                    : `Turn-by-turn directions (${activeRoute.steps.length})`}
                </span>
                <span>{showSteps ? '▲' : '▼'}</span>
              </button>

              {showSteps && (
                <ol className="nav-steps-list">
                  {activeRoute.steps.map((step, i) => (
                    <li key={i}>
                      <span>{step.instruction}</span>
                      <small>{formatRouteDistance(step.distanceMetres)}</small>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
