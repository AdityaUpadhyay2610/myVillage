import { useState } from 'react'
import type { HouseRecord, Language, VillageLandmark } from '../../data'
import { formatFileSize, validateHouseImage } from '../../lib/housesApi'
import { MAX_IMAGE_BYTES } from '../../lib/supabase'

type GalleryFilter = 'all' | 'temple' | 'school'

interface GalleryEntry {
  key: string
  category: 'temple' | 'school'
  title: { en: string; hi: string }
  description: { en: string; hi: string }
  imageUrl: string
  hasDbImage: boolean
  is360: boolean
  addedBy?: string | null
  mediaRecord?: HouseRecord | null
  landmark?: VillageLandmark
  communityRecord?: HouseRecord
}

interface GallerySectionProps {
  language: Language
  landmarks: VillageLandmark[]
  landmarkMedia: Record<string, HouseRecord>
  communityPlaces: HouseRecord[]
  storageMode: 'supabase' | 'local'
  refreshing: boolean
  onRefresh: () => void
  onUploadLandmarkPhoto: (landmark: VillageLandmark, file: File, is360: boolean) => Promise<void>
  onUploadCommunityPhoto: (record: HouseRecord, file: File) => Promise<void>
  onViewPhoto: (record: HouseRecord) => void
  onLocateLandmark: (landmark: VillageLandmark) => void
  onLocateCommunityPlace: (record: HouseRecord) => void
}

export default function GallerySection({
  language,
  landmarks,
  landmarkMedia,
  communityPlaces,
  storageMode,
  refreshing,
  onRefresh,
  onUploadLandmarkPhoto,
  onUploadCommunityPhoto,
  onViewPhoto,
  onLocateLandmark,
  onLocateCommunityPlace,
}: GallerySectionProps) {
  const isHindi = language === 'hi'
  const [filter, setFilter] = useState<GalleryFilter>('all')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [cardError, setCardError] = useState<{ key: string; message: string } | null>(null)

  // Combine default landmarks (excluding village centre pins) + community-added temples & schools
  const defaultEntries: GalleryEntry[] = landmarks
    .filter((item) => item.kind !== 'village')
    .map((landmark) => {
      const media = landmarkMedia[landmark.id]
      return {
        key: `lm-${landmark.id}`,
        category: landmark.kind === 'school' ? 'school' : 'temple',
        title: landmark.name,
        description: landmark.story,
        imageUrl: media?.imageUrl || landmark.photo,
        hasDbImage: Boolean(media?.imageUrl),
        is360: Boolean(media?.is360),
        mediaRecord: media ?? null,
        landmark,
      }
    })

  const communityEntries: GalleryEntry[] = communityPlaces
    .filter((item) => item.placeType === 'temple' || item.placeType === 'school')
    .map((record) => {
      const isSchool = record.placeType === 'school'
      const fallbackImg = isSchool ? '/images/sample-school.svg' : '/images/sample-temple.svg'
      return {
        key: `cm-${record.id}`,
        category: isSchool ? 'school' : 'temple',
        title: {
          en: record.familyName,
          hi: record.familyNameHi || record.familyName,
        },
        description: {
          en:
            record.note ||
            (isSchool
              ? 'Community-added school in Basudewa village.'
              : 'Community-added temple in Basudewa village.'),
          hi:
            record.note ||
            (isSchool
              ? 'बसुदेवा गाँव में जोड़ा गया विद्यालय।'
              : 'बसुदेवा गाँव में जोड़ा गया मंदिर।'),
        },
        imageUrl: record.imageUrl || fallbackImg,
        hasDbImage: Boolean(record.imageUrl),
        is360: Boolean(record.is360),
        addedBy: record.addedBy,
        mediaRecord: record.imageUrl ? record : null,
        communityRecord: record,
      }
    })

  const allEntries = [...defaultEntries, ...communityEntries]
  const templesCount = allEntries.filter((e) => e.category === 'temple').length
  const schoolsCount = allEntries.filter((e) => e.category === 'school').length
  const uploadedCount = allEntries.filter((e) => e.hasDbImage).length

  const visibleEntries = allEntries.filter((entry) => {
    if (filter === 'all') return true
    return entry.category === filter
  })

  const handleFileChange = async (
    entry: GalleryEntry,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const validationError = validateHouseImage(file)
    if (validationError) {
      setCardError({
        key: entry.key,
        message:
          isHindi && file.size > MAX_IMAGE_BYTES
            ? `फ़ोटो ${formatFileSize(file.size)} की है। अधिकतम सीमा 5.00 MB है।`
            : validationError,
      })
      return
    }

    setCardError(null)
    setBusyKey(entry.key)
    try {
      if (entry.landmark) {
        await onUploadLandmarkPhoto(entry.landmark, file, entry.is360)
      } else if (entry.communityRecord) {
        await onUploadCommunityPhoto(entry.communityRecord, file)
      }
    } catch (err) {
      setCardError({
        key: entry.key,
        message: err instanceof Error ? err.message : 'Upload failed.',
      })
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <section className="page-section gallery-section" id="gallery">
      <div className="page-inner">
        <div className="gallery-header-row">
          <div>
            <p className="eyebrow">
              <span>02</span>{isHindi ? 'गाँव के प्रमुख स्थल' : 'EXPLORE THE VILLAGE'}
            </p>
            <h2 className="section-heading">
              {isHindi ? 'गैलरी' : 'Gallery'}<span className="title-period"></span>
            </h2>
            <p className="gallery-lede">
              {isHindi
                ? 'बसुदेवा के सभी मंदिरों और प्राथमिक स्कूल की तस्वीरें — डेटाबेस में फ़ोटो या नया मंदिर जोड़ते ही यहाँ अपने-आप अपडेट हो जाता है।'
                : 'Explore every temple and school in Basudewa — places and photos load directly from the database and update automatically when added or replaced.'}
            </p>
          </div>

          <div className="gallery-sync-wrap">
            <span className={`gallery-sync-pill${storageMode === 'supabase' ? ' is-live' : ''}`}>
              <i aria-hidden="true" />
              <span>
                {storageMode === 'supabase'
                  ? isHindi
                    ? `लाइव डेटाबेस · ${uploadedCount}/${allEntries.length} फ़ोटो`
                    : `Live DB · ${uploadedCount}/${allEntries.length} photos`
                  : isHindi
                    ? `स्थानीय मोड · ${uploadedCount}/${allEntries.length} फ़ोटो`
                    : `Local mode · ${uploadedCount}/${allEntries.length} photos`}
              </span>
            </span>
            <button
              type="button"
              className="gallery-refresh-btn"
              onClick={onRefresh}
              disabled={refreshing}
              title={isHindi ? 'डेटाबेस से ताज़ा फ़ोटो लाएँ' : 'Sync latest images from database'}
            >
              <span className={refreshing ? 'spin' : ''} aria-hidden="true">↻</span>
              <span>{isHindi ? 'ताज़ा करें' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <div className="gallery-filter-bar" role="tablist" aria-label={isHindi ? 'स्थान फ़िल्टर' : 'Filter places'}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={filter === 'all' ? 'active' : ''}
            onClick={() => setFilter('all')}
          >
            {isHindi ? `सभी (${allEntries.length})` : `All (${allEntries.length})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'temple'}
            className={filter === 'temple' ? 'active' : ''}
            onClick={() => setFilter('temple')}
          >
            ॐ {isHindi ? `मंदिर (${templesCount})` : `Temples (${templesCount})`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'school'}
            className={filter === 'school' ? 'active' : ''}
            onClick={() => setFilter('school')}
          >
            🎓 {isHindi ? `स्कूल (${schoolsCount})` : `Schools (${schoolsCount})`}
          </button>
        </div>

        <div className="gallery-grid">
          {visibleEntries.map((entry) => {
            const displayTitle = isHindi ? entry.title.hi : entry.title.en
            const displaySub = isHindi ? entry.title.en : entry.title.hi
            const displayDesc = isHindi ? entry.description.hi : entry.description.en
            const isBusy = busyKey === entry.key
            const errorHere = cardError?.key === entry.key ? cardError.message : null
            const kindBadge =
              entry.category === 'school'
                ? isHindi ? 'विद्यालय' : 'SCHOOL'
                : isHindi ? 'मंदिर' : 'TEMPLE'

            return (
              <article className="gallery-card" key={entry.key}>
                <div
                  className={`gallery-media${entry.hasDbImage ? ' is-clickable' : ''}`}
                  onClick={() => {
                    if (entry.hasDbImage && entry.mediaRecord) onViewPhoto(entry.mediaRecord)
                  }}
                >
                  <img
                    src={entry.imageUrl}
                    alt={displayTitle}
                    loading="lazy"
                  />
                  <div className="gallery-media-badges">
                    <span className={`gallery-kind-badge kind-${entry.category}`}>
                      {kindBadge}
                    </span>
                    {entry.hasDbImage ? (
                      <span className="gallery-db-badge">
                        {entry.is360 ? '360° · DB' : isHindi ? 'डेटाबेस फ़ोटो' : 'LIVE PHOTO'}
                      </span>
                    ) : (
                      <span className="gallery-empty-badge">
                        {isHindi ? 'फ़ोटो बाकी' : 'NO PHOTO YET'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="gallery-card-body">
                  <p className="gallery-card-sub">{displaySub}</p>
                  <h3>{displayTitle}</h3>
                  <p className="gallery-card-desc">{displayDesc}</p>
                  {entry.addedBy && (
                    <small className="gallery-added-by">
                      {isHindi ? `जोड़ा गया: ${entry.addedBy}` : `Added by ${entry.addedBy}`}
                    </small>
                  )}

                  {errorHere && <p className="gallery-card-error" role="alert">{errorHere}</p>}

                  <div className="gallery-card-actions">
                    <label className={`gallery-upload-action${isBusy ? ' is-busy' : ''}`}>
                      <span>
                        {isBusy
                          ? isHindi ? 'अपलोड हो रहा है…' : 'Uploading…'
                          : entry.hasDbImage
                            ? isHindi ? 'फ़ोटो बदलें' : 'Replace photo'
                            : isHindi ? '+ फ़ोटो जोड़ें' : '+ Add photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleFileChange(entry, e)}
                        disabled={isBusy}
                      />
                    </label>

                    <button
                      type="button"
                      className="gallery-map-btn"
                      onClick={() => {
                        if (entry.landmark) onLocateLandmark(entry.landmark)
                        else if (entry.communityRecord) onLocateCommunityPlace(entry.communityRecord)
                      }}
                    >
                      {isHindi ? 'नक्शे पर' : 'On map'} ↗
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
