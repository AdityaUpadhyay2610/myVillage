import { useRef, useState } from 'react'
import type { Language, StreetViewPhoto } from '../data'

interface StreetViewModalProps {
  photos: StreetViewPhoto[]
  initialIndex?: number
  language: Language
  onClose: () => void
}

export default function StreetViewModal({
  photos,
  initialIndex = 0,
  language,
  onClose,
}: StreetViewModalProps) {
  const isHindi = language === 'hi'
  const [index, setIndex] = useState(Math.min(initialIndex, Math.max(0, photos.length - 1)))
  const [panX, setPanX] = useState(50)
  const [zoom, setZoom] = useState(1)
  const draggingRef = useRef<{ active: boolean; startX: number; startPan: number }>({
    active: false,
    startX: 0,
    startPan: 50,
  })

  if (!photos.length) return null
  const current = photos[index]

  const onPointerDown = (event: React.PointerEvent) => {
    draggingRef.current = { active: true, startX: event.clientX, startPan: panX }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent) => {
    if (!draggingRef.current.active) return
    const delta = event.clientX - draggingRef.current.startX
    const next = Math.max(0, Math.min(100, draggingRef.current.startPan - delta * 0.14))
    setPanX(next)
  }

  const onPointerUp = () => {
    draggingRef.current.active = false
  }

  const go = (delta: number) => {
    setIndex((prev) => (prev + delta + photos.length) % photos.length)
    setPanX(50)
    setZoom(1)
  }

  return (
    <div
      className="streetview-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isHindi ? 'गाँव फ़ोटो / 360° दृश्य' : 'Village photo / 360° viewer'}
    >
      <div className="sv-topbar">
        <div>
          <strong>{isHindi ? current.title.hi : current.title.en}</strong>
          <small>
            {current.is360
              ? isHindi ? '360° पैनोरमा · देखने के लिए खींचें' : '360° Panorama · Drag left/right to look around'
              : isHindi ? 'ग्राम फ़ोटो दृश्य' : 'Village Street Photo'}
            {' · '}
            {current.lat.toFixed(5)}° N, {current.lon.toFixed(5)}° E
          </small>
        </div>

        <div className="sv-topbar-actions">
          <a
            href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${current.lat},${current.lon}`}
            target="_blank"
            rel="noreferrer"
            className="sv-google-link"
          >
            {isHindi ? 'Google Street View ↗' : 'Google Street View ↗'}
          </a>
          <button type="button" className="sat-close-btn" onClick={onClose}>
            <span>×</span>
            <span>{isHindi ? 'बंद करें' : 'Close'}</span>
          </button>
        </div>
      </div>

      <div
        className={`sv-stage${current.is360 ? ' is-360' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {current.is360 ? (
          <div
            className="sv-panorama-bg"
            style={{
              backgroundImage: `url("${current.imageUrl}")`,
              backgroundPosition: `${panX}% 50%`,
              transform: `scale(${zoom})`,
            }}
          />
        ) : (
          <img
            src={current.imageUrl}
            alt={isHindi ? current.title.hi : current.title.en}
            style={{ transform: `scale(${zoom})` }}
            draggable={false}
          />
        )}
      </div>

      <div className="sv-bottom-bar">
        <div className="sv-zoom-group">
          <button type="button" onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}>−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}>+</button>
        </div>

        {photos.length > 1 && (
          <div className="sv-nav-group">
            <button type="button" onClick={() => go(-1)}>← {isHindi ? 'पिछला' : 'Prev'}</button>
            <span>{index + 1} / {photos.length}</span>
            <button type="button" onClick={() => go(1)}>{isHindi ? 'अगला' : 'Next'} →</button>
          </div>
        )}
      </div>
    </div>
  )
}
