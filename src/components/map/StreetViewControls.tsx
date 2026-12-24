import type { Language } from '../../data'

interface StreetViewControlsProps {
  language: Language
  photoCount: number
  onMoveForward: () => void
  onMoveBackward: () => void
  onTurnLeft: () => void
  onTurnRight: () => void
  onOpenGallery: () => void
  onExit: () => void
}

export default function StreetViewControls({
  language,
  photoCount,
  onMoveForward,
  onMoveBackward,
  onTurnLeft,
  onTurnRight,
  onOpenGallery,
  onExit,
}: StreetViewControlsProps) {
  const isHindi = language === 'hi'

  return (
    <div className="streetview-hud" role="toolbar" aria-label={isHindi ? 'स्ट्रीट व्यू नियंत्रण' : 'Street View controls'}>
      <div className="streetview-label">
        <span>◎</span>
        <span>{isHindi ? '3D गली दृश्य' : '3D Lane View'}</span>
      </div>

      <div className="streetview-pad">
        <button type="button" onClick={onTurnLeft} title={isHindi ? 'बाएँ मुड़ें' : 'Turn left'} aria-label={isHindi ? 'बाएँ मुड़ें' : 'Turn left'}>↺</button>
        <button type="button" onClick={onMoveForward} title={isHindi ? 'आगे बढ़ें' : 'Move forward'} aria-label={isHindi ? 'आगे बढ़ें' : 'Move forward'}>↑</button>
        <button type="button" onClick={onMoveBackward} title={isHindi ? 'पीछे जाएँ' : 'Move backward'} aria-label={isHindi ? 'पीछे जाएँ' : 'Move backward'}>↓</button>
        <button type="button" onClick={onTurnRight} title={isHindi ? 'दाएँ मुड़ें' : 'Turn right'} aria-label={isHindi ? 'दाएँ मुड़ें' : 'Turn right'}>↻</button>
      </div>

      {photoCount > 0 && (
        <button type="button" className="streetview-gallery-btn" onClick={onOpenGallery}>
          📷 {isHindi ? `फ़ोटो (${photoCount})` : `Photos (${photoCount})`}
        </button>
      )}

      <button type="button" className="streetview-exit-btn" onClick={onExit}>
        {isHindi ? 'बाहर निकलें' : 'Exit'}
      </button>
    </div>
  )
}
