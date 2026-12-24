import { useEffect, useRef, useState } from 'react'
import type { DesignationTag, Language, PersonCardData } from '../data'
import { formatFileSize } from '../lib/housesApi'
import { DESIGNATION_OPTIONS, validatePersonImage } from '../lib/peopleApi'
import { MAX_PEOPLE_IMAGE_BYTES } from '../lib/supabase'

interface PersonEditorModalProps {
  person: PersonCardData | null // null = adding new person
  language: Language
  storageMode: 'supabase' | 'local'
  onSave: (payload: {
    id: string
    isDefault: boolean
    nameEn: string
    nameHi: string
    designationTag: DesignationTag
    roleEn: string
    roleHi: string
    messageEn: string
    messageHi: string
    imageFile: File | null
    existingPhoto: string | null
    existingImagePath: string | null
    existingImageSizeBytes: number | null
  }) => Promise<void>
  onDelete?: (person: PersonCardData) => Promise<void>
  onClose: () => void
}

export default function PersonEditorModal({
  person,
  language,
  storageMode,
  onSave,
  onDelete,
  onClose,
}: PersonEditorModalProps) {
  const isHindi = language === 'hi'
  const isNew = !person
  const isPlaceholder = Boolean(person?.placeholder)

  const initialTag: DesignationTag = person?.designationTag ?? 'member'
  const initialOpt = DESIGNATION_OPTIONS.find((opt) => opt.value === initialTag)

  const [designationTag, setDesignationTag] = useState<DesignationTag>(initialTag)
  const [roleEn, setRoleEn] = useState(person?.role.en ?? initialOpt?.en ?? '')
  const [roleHi, setRoleHi] = useState(person?.role.hi ?? initialOpt?.hi ?? '')
  const [nameEn, setNameEn] = useState(isPlaceholder ? '' : person?.name.en ?? '')
  const [nameHi, setNameHi] = useState(isPlaceholder ? '' : person?.name.hi ?? '')
  const [messageEn, setMessageEn] = useState(isPlaceholder ? '' : person?.message.en ?? '')
  const [messageHi, setMessageHi] = useState(isPlaceholder ? '' : person?.message.hi ?? '')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    person?.photo && !person.photo.includes('person-placeholder') ? person.photo : null,
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const blobUrlRef = useRef<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
        blobUrlRef.current = null
      }
    }
  }, [onClose])

  const handleSelectTag = (tag: DesignationTag) => {
    setDesignationTag(tag)
    const option = DESIGNATION_OPTIONS.find((opt) => opt.value === tag)
    if (option) {
      setRoleEn(option.en)
      setRoleHi(option.hi)
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const validationError = validatePersonImage(file)
    if (validationError) {
      setError(
        isHindi && file.size >= MAX_PEOPLE_IMAGE_BYTES
          ? `फ़ोटो ${formatFileSize(file.size)} की है। कृपया 2 MB से छोटी फ़ोटो चुनें।`
          : validationError,
      )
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
    if (!nameEn.trim()) {
      setError(isHindi ? 'कृपया व्यक्ति का नाम लिखें।' : 'Please enter the person’s name.')
      return
    }
    if (!roleEn.trim()) {
      setError(isHindi ? 'कृपया पदनाम (Designation) चुनें या लिखें।' : 'Please choose or enter a designation.')
      return
    }
    setError(null)
    setSaving(true)
    try {
      const id = person?.id ?? `person-${crypto.randomUUID()}`
      await onSave({
        id,
        isDefault: Boolean(person?.isDefault),
        nameEn: nameEn.trim(),
        nameHi: nameHi.trim(),
        designationTag,
        roleEn: roleEn.trim(),
        roleHi: roleHi.trim(),
        messageEn: messageEn.trim(),
        messageHi: messageHi.trim(),
        imageFile,
        existingPhoto: person?.photo && !person.photo.includes('person-placeholder') ? person.photo : null,
        existingImagePath: person?.imagePath ?? null,
        existingImageSizeBytes: person?.imageSizeBytes ?? null,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save card.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!person || !onDelete) return
    setSaving(true)
    setError(null)
    try {
      await onDelete(person)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete card.')
    } finally {
      setSaving(false)
    }
  }

  const initials = (nameEn || person?.name.en || 'B')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  return (
    <div
      className="person-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="person-editor-modal">
        <div className="panel-header">
          <div>
            <p className="panel-kicker">
              {isHindi ? 'सदस्य कार्ड · < 2 MB फ़ोटो' : 'PEOPLE CARD · PHOTO UNDER 2 MB'}
            </p>
            <h2 id="person-editor-title">
              {isNew
                ? isHindi ? 'नया सदस्य जोड़ें' : 'Add person card'
                : isHindi ? 'सदस्य कार्ड संपादित करें' : 'Edit person card'}
            </h2>
          </div>
          <button
            type="button"
            className="panel-close-btn"
            onClick={onClose}
            aria-label={isHindi ? 'बंद करें' : 'Close'}
          >
            ×
          </button>
        </div>

        <form className="person-editor-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="person-upload-row">
            <div className="person-upload-avatar">
              {previewUrl ? (
                <img src={previewUrl} alt={nameEn || 'Preview'} />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="person-upload-meta">
              <label className="upload-file-btn person-upload-btn">
                <span>
                  {previewUrl
                    ? isHindi ? 'फ़ोटो बदलें (< 2 MB)' : 'Change photo (< 2 MB)'
                    : isHindi ? '+ फ़ोटो चुनें (< 2 MB)' : '+ Upload photo (< 2 MB)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                />
              </label>
              <small>
                {imageFile
                  ? `${formatFileSize(imageFile.size)} / 2 MB`
                  : person?.imageSizeBytes
                    ? `${formatFileSize(person.imageSizeBytes)} / 2 MB`
                    : isHindi
                      ? 'केवल JPEG, PNG या WebP · अधिकतम 2 MB से कम'
                      : 'JPEG, PNG or WebP · Must be less than 2 MB'}
              </small>
            </div>
          </div>

          <div className="field-label">
            <span>{isHindi ? 'पदनाम टैग चुनें (Designation) *' : 'Designation tag *'}</span>
            <div className="designation-chip-grid" role="radiogroup" aria-label={isHindi ? 'पदनाम' : 'Designation'}>
              {DESIGNATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={designationTag === opt.value}
                  className={`designation-option tag-${opt.value}${designationTag === opt.value ? ' active' : ''}`}
                  onClick={() => handleSelectTag(opt.value)}
                >
                  <span aria-hidden="true">{opt.icon}</span>
                  <span>{isHindi ? opt.hi : opt.en}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="person-field-grid">
            <label className="field-label">
              <span>{isHindi ? 'पदनाम (English) *' : 'Designation label (English) *'}</span>
              <input
                type="text"
                maxLength={80}
                value={roleEn}
                onChange={(e) => setRoleEn(e.target.value)}
                placeholder="e.g. Gram Pradhan, Teacher"
                required
              />
            </label>
            <label className="field-label">
              <span>{isHindi ? 'पदनाम (हिंदी)' : 'Designation (Hindi)'}</span>
              <input
                type="text"
                maxLength={80}
                value={roleHi}
                onChange={(e) => setRoleHi(e.target.value)}
                placeholder="जैसे — ग्राम प्रधान"
              />
            </label>
          </div>

          <div className="person-field-grid">
            <label className="field-label">
              <span>{isHindi ? 'पूरा नाम (English) *' : 'Full name (English) *'}</span>
              <input
                type="text"
                maxLength={80}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Aditya Upadhyay"
                required
              />
            </label>
            <label className="field-label">
              <span>{isHindi ? 'पूरा नाम (हिंदी)' : 'Full name (Hindi)'}</span>
              <input
                type="text"
                maxLength={80}
                value={nameHi}
                onChange={(e) => setNameHi(e.target.value)}
                placeholder="जैसे — आदित्य उपाध्याय"
              />
            </label>
          </div>

          <label className="field-label">
            <span>{isHindi ? 'संक्षिप्त संदेश / परिचय (English)' : 'Short message / bio (English)'}</span>
            <textarea
              rows={2}
              maxLength={280}
              value={messageEn}
              onChange={(e) => setMessageEn(e.target.value)}
              placeholder="Write a short message for the village page…"
            />
          </label>

          <label className="field-label">
            <span>{isHindi ? 'संदेश (हिंदी — वैकल्पिक)' : 'Short message (Hindi — optional)'}</span>
            <textarea
              rows={2}
              maxLength={280}
              value={messageHi}
              onChange={(e) => setMessageHi(e.target.value)}
              placeholder="गाँव के लिए छोटा संदेश…"
            />
          </label>

          <p className="house-storage-note">
            {storageMode === 'supabase'
              ? isHindi
                ? 'Supabase डेटाबेस में सभी के लिए सहेजा जाएगा।'
                : 'Saved to Supabase database for all visitors.'
              : isHindi
                ? 'स्थानीय मोड: अभी इस ब्राउज़र में सहेजा जाएगा।'
                : 'Local mode: saved in this browser for now.'}
          </p>

          {error && <p className="editor-error" role="alert">{error}</p>}

          <div className="editor-actions">
            <button type="submit" className="editor-save-btn" disabled={saving}>
              {saving
                ? isHindi ? 'सहेज रहा है…' : 'Saving…'
                : isNew
                  ? isHindi ? 'कार्ड जोड़ें' : 'Add person card'
                  : isHindi ? 'बदलाव सहेजें' : 'Save changes'}
            </button>
            {!isNew && !person?.isDefault && onDelete && (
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
        </form>
      </div>
    </div>
  )
}
