import type { Language, OfflineProgress } from '../../data'
import { formatFileSize } from '../../lib/housesApi'

interface MapLayerControlsProps {
  language: Language
  showBuildings3D: boolean
  showHouseLabels: boolean
  addHouseMode: boolean
  streetViewMode: boolean
  navOpen: boolean
  offlineProgress: OfflineProgress
  houseCount: number
  onToggleBuildings3D: () => void
  onToggleHouseLabels: () => void
  onToggleAddHouse: () => void
  onToggleStreetView: () => void
  onToggleNav: () => void
  onSaveOffline: () => void
}

export default function MapLayerControls({
  language,
  showBuildings3D,
  showHouseLabels,
  addHouseMode,
  streetViewMode,
  navOpen,
  offlineProgress,
  houseCount,
  onToggleBuildings3D,
  onToggleHouseLabels,
  onToggleAddHouse,
  onToggleStreetView,
  onToggleNav,
  onSaveOffline,
}: MapLayerControlsProps) {
  const isHindi = language === 'hi'
  const percent =
    offlineProgress.total > 0
      ? Math.round((offlineProgress.done / offlineProgress.total) * 100)
      : 0

  return (
    <div className="sat-layer-controls" role="toolbar" aria-label={isHindi ? 'नक्शा परतें और उपकरण' : 'Map layers and tools'}>
      <button
        type="button"
        className={`sat-layer-btn${showBuildings3D ? ' active' : ''}`}
        onClick={onToggleBuildings3D}
      >
        <span aria-hidden="true">⬢</span>
        <span>{isHindi ? '3D भवन' : '3D Buildings'}</span>
      </button>

      <button
        type="button"
        className={`sat-layer-btn${showHouseLabels ? ' active' : ''}`}
        onClick={onToggleHouseLabels}
      >
        <span aria-hidden="true">⌂</span>
        <span>
          {isHindi ? `परिवार घर (${houseCount})` : `Family Houses (${houseCount})`}
        </span>
      </button>

      <button
        type="button"
        className={`sat-layer-btn${addHouseMode ? ' active accent' : ''}`}
        onClick={onToggleAddHouse}
      >
        <span aria-hidden="true">+</span>
        <span>{isHindi ? 'स्थान जोड़ें' : 'Add place'}</span>
      </button>

      <button
        type="button"
        className={`sat-layer-btn${navOpen ? ' active accent' : ''}`}
        onClick={onToggleNav}
      >
        <span aria-hidden="true">➤</span>
        <span>{isHindi ? 'मार्गदर्शक' : 'Navigate'}</span>
      </button>

      <button
        type="button"
        className={`sat-layer-btn${streetViewMode ? ' active accent' : ''}`}
        onClick={onToggleStreetView}
      >
        <span aria-hidden="true">◎</span>
        <span>{isHindi ? 'स्ट्रीट व्यू' : 'Street View'}</span>
      </button>

      <button
        type="button"
        className={`sat-layer-btn${offlineProgress.completed ? ' active' : ''}`}
        onClick={onSaveOffline}
        disabled={offlineProgress.running}
      >
        <span aria-hidden="true">{offlineProgress.running ? '⏳' : offlineProgress.completed ? '✓' : '↓'}</span>
        <span>
          {offlineProgress.running
            ? `${percent}%`
            : offlineProgress.completed
              ? isHindi
                ? `सहेजा (${formatFileSize(offlineProgress.cachedBytes)})`
                : `Offline (${formatFileSize(offlineProgress.cachedBytes)})`
              : isHindi
                ? 'ऑफ़लाइन सहेजें'
                : 'Save offline'}
        </span>
      </button>
    </div>
  )
}
