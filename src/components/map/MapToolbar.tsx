import type { Language } from '../../data'

interface MapToolbarProps {
  language: Language
  isOnline: boolean
  storageMode: 'supabase' | 'local'
  addHouseMode: boolean
  onClose: () => void
}

export default function MapToolbar({
  language,
  isOnline,
  storageMode,
  addHouseMode,
  onClose,
}: MapToolbarProps) {
  const isHindi = language === 'hi'

  return (
    <div className="sat-toolbar-top">
      <div className="sat-toolbar-title">
        <span className={`sat-toolbar-dot${isOnline ? '' : ' dot-offline'}`} />
        <div>
          <strong>{isHindi ? 'बसुदेवा · 3D उपग्रह नक्शा' : 'Basudewa · 3D Satellite Map'}</strong>
          <small>
            {addHouseMode
              ? isHindi
                ? 'घर, मंदिर या स्कूल जोड़ने के लिए नक्शे पर किसी जगह पर क्लिक करें'
                : 'Tap any spot on the map to add a House, Temple, or School'
              : isOnline
                ? storageMode === 'supabase'
                  ? isHindi
                    ? 'ऑनलाइन · डेटाबेस सिंक चालू'
                    : 'Online · Database sync active'
                  : isHindi
                    ? 'ऑनलाइन · स्थानीय संग्रहण (Supabase .env जोड़ें)'
                    : 'Online · Local storage mode (add Supabase .env to share)'
                : isHindi
                  ? 'ऑफ़लाइन मोड · सहेजा गया डेटा दिखाया जा रहा है'
                  : 'Offline mode · Showing cached map & labels'}
          </small>
        </div>
      </div>

      <button
        type="button"
        className="sat-close-btn"
        onClick={onClose}
        aria-label={isHindi ? 'नक्शा बंद करें' : 'Close map'}
      >
        <span>×</span>
        <span>{isHindi ? 'मुख्य पृष्ठ' : 'Back to home'}</span>
      </button>
    </div>
  )
}
