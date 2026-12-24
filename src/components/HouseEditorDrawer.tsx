import { useEffect, useRef, useState } from 'react'
import type { HouseRecord, Language, PlaceType } from '../data'
import { formatFileSize, validateHouseImage } from '../lib/housesApi'
import { MAX_IMAGE_BYTES } from '../lib/supabase'

const CONTRIBUTOR_STORAGE_KEY = 'basudewa-contributor-name'

interface HouseEditorDrawerProps {
  house: HouseRecord
  isNew: boolean
  language: Language
  storageMode: 'supabase' | 'local'
  onSave: (payload: {
    familyName: string
    familyNameHi: string
    note: string
    is360: boolean
    placeType: PlaceType
    addedBy: string
    imageFile: File | null
  }) => Promise<void>
  onDelete: (house: HouseRecord) => Promise<void>
  onViewPhoto: (house: HouseRecord) => void
  onClose: () => void
}

const PLACE_TYPE_OPTIONS: Array<{ value: PlaceType; icon: string; en: string; hi: string }> = [
  { value: 'house', icon: '⌂', en: 'House', hi: 'घर' },
  { value: 'temple', icon: 'ॐ', en: 'Temple', hi: 'मंदिर' },
  { value: 'school', icon: '🎓', en: 'School', hi: 'स्कूल' },
]

export default function HouseEditorDrawer({
  house,
  isNew,
  language,
  storageMode,
  onSave,
  onDelete,
  onViewPhoto,
  onClose,
}: HouseEditorDrawerProps) {
  const isHindi = language === 'hi'
  const [placeType, setPlaceType] = useState<PlaceType>(house.placeType ?? 'house')
  const [addedBy, setAddedBy] = useState(() => {
    if (house.addedBy) return house.addedBy
    try {
      return localStorage.getItem(CONTRIBUTOR_STORAGE_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [familyName, setFamilyName] = useState(
    house.familyName === 'Family House' ? '' : house.familyName,
  )
  const [familyNameHi, setFamilyNameHi] = useState(
    house.familyNameHi === 'परिवार का घर' ? '' : house.familyNameHi ?? '',
  )
  const [note, setNote] = useState(house.note ?? '')
  const [is360, setIs360] = useState(Boolean(house.is360))
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(house.imageUrl ?? null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const blobUrlRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
        blobUrlRef.current = null
      }
    }
  }, [])

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const validationError = validateHouseImage(file)
    if (validationError) {
      setError(
        isHindi && file.size > MAX_IMAGE_BYTES
          ? `फ़ोटो ${formatFileSize(file.size)} की है। अधिकतम सीमा 5.00 MB है।`
          : validationError,
      )
      event.target.value = ''
      return
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current)
    }
    const nextUrl = URL.createObjectURL(file)
    blobUrlRef.current = nextUrl
    setError(null)
    setImageFile(file)
    setPreviewUrl(nextUrl)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!familyName.trim()) {
      setError(isHindi ? 'कृपया स्थान या परिवार का नाम लिखें।' : 'Please enter the place or family name.')
      return
    }
    if (!addedBy.trim()) {
      setError(isHindi ? 'कृपया अपना नाम लिखें।' : 'Please enter your name so others know who added this place.')
      return
    }
    try {
      localStorage.setItem(CONTRIBUTOR_STORAGE_KEY, addedBy.trim())
    } catch {
      // Ignore storage errors
    }

    setError(null)
    setSaving(true)
    try {
      await onSave({
        familyName: familyName.trim(),
        familyNameHi: familyNameHi.trim(),
        note: note.trim(),
        is360,
        placeType,
        addedBy: addedBy.trim(),
        imageFile,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save place details.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setSaving(true)
    setError(null)
    try {
      await onDelete(house)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete place label.')
    } finally {
      setSaving(false)
    }
  }

  const namePlaceholderEn =
    placeType === 'school'
      ? 'e.g. Primary School Basudewa'
      : placeType === 'temple'
        ? 'e.g. Hanuman Mandir'
        : 'e.g. Sharma Family House'
  const namePlaceholderHi =
    placeType === 'school'
      ? 'जैसे — प्राथमिक विद्यालय बसुदेवा'
      : placeType === 'temple'
        ? 'जैसे — हनुमान मंदिर'
        : 'जैसे — शर्मा परिवार का घर'

  const activeTypeLabel = PLACE_TYPE_OPTIONS.find((opt) => opt.value === placeType)

  return (
    <aside
      className="house-editor-drawer"
      role="dialog"
      aria-modal="false"
      aria-labelledby="house-editor-title"
    >
      <div className="panel-header">
        <div>
          <p className="panel-kicker">
            {isHindi
              ? `${activeTypeLabel?.hi ?? 'स्थान'} · लेबल व फ़ोटो`
              : `${(activeTypeLabel?.en ?? 'PLACE').toUpperCase()} · LABEL & PHOTO`}
          </p>
          <h2 id="house-editor-title">
            {isNew
              ? isHindi ? 'नया स्थान जोड़ें' : 'Add place label'
              : house.familyName}
          </h2>
          {!isNew && house.addedBy && (
            <small className="editor-added-by-badge">
              {isHindi ? `जोड़ा गया: ${house.addedBy}` : `Added by ${house.addedBy}`}
            </small>
          )}
        </div>
        <button
          type="button"
          className="panel-close-btn"
          onClick={onClose}
          aria-label={isHindi ? 'बंद करें' : 'Close editor'}
        >
          ×
        </button>
      </div>

      <form className="house-editor-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="field-label">
          <span>{isHindi ? 'स्थान का प्रकार (टैग) *' : 'Place type tag *'}</span>
          <div className="place-type-group" role="radiogroup" aria-label={isHindi ? 'स्थान का प्रकार' : 'Place type'}>
            {PLACE_TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={placeType === option.value}
                className={`place-type-pill kind-${option.value}${placeType === option.value ? ' active' : ''}`}
                onClick={() => setPlaceType(option.value)}
              >
                <span aria-hidden="true">{option.icon}</span>
                <span>{isHindi ? option.hi : option.en}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="house-preview-box">
          {previewUrl ? (
            <>
              <img src={previewUrl} alt={familyName || 'Place preview'} />
              <div className="house-preview-actions">
                {imageFile && (
                  <span className="size-chip">{formatFileSize(imageFile.size)} / 5 MB</span>
                )}
                {!imageFile && house.imageSizeBytes && (
                  <span className="size-chip">{formatFileSize(house.imageSizeBytes)}</span>
                )}
                {!isNew && house.imageUrl && (
                  <button
                    type="button"
                    className="preview-view-btn"
                    onClick={() => onViewPhoto(house)}
                  >
                    ◎ {isHindi ? 'बड़ा देखें' : 'Street View'}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="house-preview-empty">
              <span>{activeTypeLabel?.icon ?? '⌂'}</span>
              <small>
                {isHindi
                  ? 'फ़ोटो अपलोड करें (अधिकतम 5 MB)'
                  : 'Upload a photo (max 5 MB)'}
              </small>
            </div>
          )}
        </div>

        <label className="upload-file-btn">
          <span>
            {previewUrl
              ? isHindi ? 'फ़ोटो बदलें (≤ 5 MB)' : 'Change photo (≤ 5 MB)'
              : isHindi ? 'फ़ोटो चुनें (JPEG/PNG/WebP ≤ 5 MB)' : 'Choose photo (JPEG/PNG/WebP ≤ 5 MB)'}
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
          />
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={is360}
            onChange={(e) => setIs360(e.target.checked)}
          />
          <span>
            {isHindi
              ? 'यह 360° पैनोरमा फ़ोटो है (स्ट्रीट व्यू के लिए)'
              : 'This is a 360° panorama photo (for Street View)'}
          </span>
        </label>

        <label className="field-label">
          <span>
            {isHindi
              ? `${activeTypeLabel?.hi ?? 'स्थान'} का नाम (English) *`
              : `${activeTypeLabel?.en ?? 'Place'} name (English) *`}
          </span>
          <input
            type="text"
            maxLength={80}
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder={namePlaceholderEn}
            required
          />
        </label>

        <label className="field-label">
          <span>{isHindi ? 'हिंदी नाम (वैकल्पिक)' : 'Hindi name (optional)'}</span>
          <input
            type="text"
            maxLength={80}
            value={familyNameHi}
            onChange={(e) => setFamilyNameHi(e.target.value)}
            placeholder={namePlaceholderHi}
          />
        </label>

        <label className="field-label">
          <span>{isHindi ? 'आपका नाम (किसने जोड़ा) *' : 'Your name (Added by) *'}</span>
          <input
            type="text"
            maxLength={80}
            value={addedBy}
            onChange={(e) => setAddedBy(e.target.value)}
            placeholder={isHindi ? 'जैसे — आदित्य उपाध्याय' : 'e.g. Aditya Upadhyay'}
            required
          />
        </label>

        <label className="field-label">
          <span>{isHindi ? 'छोटा विवरण / पता (वैकल्पिक)' : 'Short note / landmark hint (optional)'}</span>
          <textarea
            maxLength={300}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              isHindi
                ? 'जैसे — शिव मंदिर के पास, उत्तर गली'
                : 'e.g. Near Shiv Mandir, north lane'
            }
          />
        </label>

        <p className="house-storage-note">
          {storageMode === 'supabase'
            ? isHindi
              ? 'Supabase डेटाबेस में सभी के लिए सहेजा जाएगा।'
              : 'Saved to Supabase database for all village visitors.'
            : isHindi
              ? 'स्थानीय मोड: अभी इस ब्राउज़र में सहेजा जाएगा।'
              : 'Local mode: saved in this browser for now.'}
        </p>

        {error && <p className="editor-error" role="alert">{error}</p>}

        <div className="editor-actions">
          <button type="submit" className="editor-save-btn" disabled={saving}>
            {saving
              ? isHindi ? 'सहेज रहा है…' : 'Saving…'
              : isHindi ? 'लेबल व फ़ोटो सहेजें' : 'Save label & photo'}
          </button>
          {!isNew && (
            <button
              type="button"
              className="editor-delete-btn"
              onClick={() => void handleDelete()}
              disabled={saving}
            >
              {isHindi ? 'हटाएँ' : 'Delete'}
            </button>
          )}
        </div>

        <small className="editor-coords">
          {house.lat.toFixed(6)}° N, {house.lon.toFixed(6)}° E
        </small>
      </form>
    </aside>
  )
}
