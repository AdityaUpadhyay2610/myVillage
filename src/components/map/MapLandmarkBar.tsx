import type { Language, VillageLandmark } from '../../data'

interface MapLandmarkBarProps {
  landmarks: VillageLandmark[]
  activeLandmarkId: string | null
  language: Language
  onSelect: (landmark: VillageLandmark) => void
}

export default function MapLandmarkBar({
  landmarks,
  activeLandmarkId,
  language,
  onSelect,
}: MapLandmarkBarProps) {
  const isHindi = language === 'hi'

  return (
    <div className="sat-landmarks-bar" role="toolbar" aria-label={isHindi ? 'प्रमुख स्थान' : 'Village landmarks'}>
      {landmarks.map((landmark) => (
        <button
          key={landmark.id}
          type="button"
          className={`sat-landmark-chip${activeLandmarkId === landmark.id ? ' active' : ''}`}
          onClick={() => onSelect(landmark)}
        >
          <i className={`chip-kind-${landmark.kind}`} />
          <span>{isHindi ? landmark.name.hi : landmark.name.en}</span>
        </button>
      ))}
    </div>
  )
}
