import type { Language } from '../../data'

interface MapZoomControlsProps {
  language: Language
  is3D: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onToggle3D: () => void
  onResetView: () => void
}

export default function MapZoomControls({
  language,
  is3D,
  onZoomIn,
  onZoomOut,
  onToggle3D,
  onResetView,
}: MapZoomControlsProps) {
  const isHindi = language === 'hi'

  return (
    <div className="sat-controls-right" aria-label={isHindi ? 'नक्शा ज़ूम नियंत्रण' : 'Map zoom controls'}>
      <button
        type="button"
        className="sat-ctrl-btn"
        onClick={onZoomIn}
        title={isHindi ? 'ज़ूम इन' : 'Zoom in'}
        aria-label={isHindi ? 'ज़ूम इन' : 'Zoom in'}
      >
        +
      </button>
      <button
        type="button"
        className="sat-ctrl-btn"
        onClick={onZoomOut}
        title={isHindi ? 'ज़ूम आउट' : 'Zoom out'}
        aria-label={isHindi ? 'ज़ूम आउट' : 'Zoom out'}
      >
        −
      </button>
      <button
        type="button"
        className={`sat-ctrl-btn sat-ctrl-text${is3D ? ' active' : ''}`}
        onClick={onToggle3D}
        title={isHindi ? '3D / 2D दृश्य बदलें' : 'Toggle 3D / 2D tilt'}
        aria-label={isHindi ? '3D / 2D दृश्य बदलें' : 'Toggle 3D / 2D tilt'}
      >
        {is3D ? '3D' : '2D'}
      </button>
      <button
        type="button"
        className="sat-ctrl-btn"
        onClick={onResetView}
        title={isHindi ? 'दृश्य रीसेट करें' : 'Reset view'}
        aria-label={isHindi ? 'दृश्य रीसेट करें' : 'Reset view'}
      >
        ↺
      </button>
    </div>
  )
}
