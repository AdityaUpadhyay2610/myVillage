import { useState } from 'react'
import type { HouseRecord, Language, VillageLandmark } from '../../data'
import { formatFileSize, validateHouseImage } from '../../lib/housesApi'
import { MAX_IMAGE_BYTES } from '../../lib/supabase'

interface LandmarkStoryCardProps {
  landmark: VillageLandmark
  mediaRecord?: HouseRecord | null
  language: Language
  onClose: () => void
  onOpenStreetView: (landmark: VillageLandmark) => void
  onNavigateTo: (landmark: VillageLandmark) => void
  onViewPhoto: (landmark: VillageLandmark, record: HouseRecord) => void
  onUploadPhoto: (landmark: VillageLandmark, file: File, is360: boolean) => Promise<void>
  onRemovePhoto: (record: HouseRecord) => Promise<void>
}

export default function LandmarkStoryCard({
  landmark,
  mediaRecord,
  language,
  onClose,
  onOpenStreetView,
  onNavigateTo,
  onViewPhoto,
  onUploadPhoto,
  onRemovePhoto,
}: LandmarkStoryCardProps) {
  const isHindi = language === 'hi'
  const [is360, setIs360] = useState(Boolean(mediaRecord?.is360))
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canUploadPhoto = landmark.kind !== 'village'
  const displayPhoto = mediaRecord?.imageUrl || landmark.photo
  const hasCustomPhoto = Boolean(mediaRecord?.imageUrl)

  const category =
    landmark.kind === 'school'
      ? isHindi ? 'विद्यालय' : 'SCHOOL'
      : landmark.kind === 'temple' || landmark.kind === 'shrine'
        ? isHindi ? 'मंदिर' : 'TEMPLE'
        : isHindi ? 'गाँव' : 'SETTLEMENT'

  const handleFilePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const validationError = validateHouseImage(file)
    if (validationError) {
      setError(
        isHindi && file.size > MAX_IMAGE_BYTES
          ? `फ़ोटो ${formatFileSize(file.size)} की है। अधिकतम सीमा 5.00 MB है।`
          : validationError,
      )
      return
    }

    setError(null)
    setUploading(true)
    try {
      await onUploadPhoto(landmark, file, is360)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async () => {
    if (!mediaRecord) return
    setError(null)
    setUploading(true)
    try {
      await onRemovePhoto(mediaRecord)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove photo.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <aside
      className="story-card map-landmark-card"
      role="dialog"
      aria-modal="false"
      aria-labelledby="landmark-card-title"
    >
      <button
        type="button"
        className="card-close"
        onClick={onClose}
        aria-label={isHindi ? 'विवरण बंद करें' : 'Close landmark details'}
      >
        ×
      </button>

      <div className="story-photo-wrap">
        <img src={displayPhoto} alt={isHindi ? landmark.name.hi : landmark.name.en} />
        <span>
          {category}
          {hasCustomPhoto && mediaRecord?.is360 ? ' · 360°' : ''}
        </span>
        {hasCustomPhoto && mediaRecord && (
          <button
            type="button"
            className="landmark-photo-expand"
            onClick={() => onViewPhoto(landmark, mediaRecord)}
          >
            {isHindi ? 'फ़ोटो देखें ↗' : 'View photo ↗'}
          </button>
        )}
      </div>

      <div className="story-card-copy">
        <p className="story-card-kicker">
          {isHindi ? landmark.name.en : landmark.name.hi}
        </p>
        <h2 id="landmark-card-title">
          {isHindi ? landmark.name.hi : landmark.name.en}
        </h2>
        <p>{isHindi ? landmark.story.hi : landmark.story.en}</p>

        {canUploadPhoto && (
          <div className="landmark-upload-box">
            <div className="landmark-lock-note">
              <span aria-hidden="true">🔒</span>
              <span>
                {isHindi
                  ? 'नाम लॉक है — केवल फ़ोटो जोड़ या बदल सकते हैं'
                  : 'Name is locked — photos only (max 5 MB)'}
              </span>
            </div>

            <label className="checkbox-row landmark-360-toggle">
              <input
                type="checkbox"
                checked={is360}
                onChange={(e) => setIs360(e.target.checked)}
                disabled={uploading}
              />
              <span>
                {isHindi ? '360° पैनोरमा फ़ोटो' : '360° panorama photo'}
              </span>
            </label>

            <div className="landmark-upload-buttons">
              <label className={`landmark-upload-btn${uploading ? ' disabled' : ''}`}>
                <span>
                  {uploading
                    ? isHindi ? 'अपलोड हो रहा है…' : 'Uploading…'
                    : hasCustomPhoto
                      ? isHindi ? 'फ़ोटो बदलें' : 'Change photo'
                      : isHindi ? '+ फ़ोटो जोड़ें' : '+ Add photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFilePick(e)}
                  disabled={uploading}
                />
              </label>

              {hasCustomPhoto && (
                <button
                  type="button"
                  className="landmark-remove-photo-btn"
                  onClick={() => void handleDelete()}
                  disabled={uploading}
                >
                  {isHindi ? 'हटाएँ' : 'Remove'}
                </button>
              )}
            </div>

            {hasCustomPhoto && mediaRecord?.imageSizeBytes && (
              <small className="landmark-photo-size">
                {formatFileSize(mediaRecord.imageSizeBytes)} / 5 MB
              </small>
            )}

            {error && <p className="editor-error landmark-upload-error" role="alert">{error}</p>}
          </div>
        )}

        <div className="landmark-card-actions">
          <button
            type="button"
            className="landmark-street-btn"
            onClick={() => onNavigateTo(landmark)}
          >
            ➤ {isHindi ? 'रास्ता' : 'Directions'}
          </button>
          <button
            type="button"
            className="landmark-street-btn"
            onClick={() => onOpenStreetView(landmark)}
          >
            ◎ {isHindi ? '3D व्यू' : '3D View'}
          </button>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${landmark.lat},${landmark.lon}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isHindi ? 'Maps ↗' : 'Maps ↗'}
          </a>
        </div>

        <small className="landmark-card-coords">
          {landmark.lat.toFixed(5)}° N, {landmark.lon.toFixed(5)}° E
          {landmark.approximate ? (isHindi ? ' · अनुमानित स्थान' : ' · approx. pin') : ''}
        </small>
      </div>
    </aside>
  )
}
