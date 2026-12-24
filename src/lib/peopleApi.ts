import type { DesignationTag, PersonCardData } from '../data'
import { formatFileSize } from './housesApi'
import {
  deleteCachedPerson,
  readCachedPeople,
  upsertCachedPerson,
  writeCachedPeople,
} from './offlineCache'
import {
  assertRateLimit,
  sanitizeImageUrl,
  sanitizeRecordId,
  sanitizeText,
  toSafeErrorMessage,
} from './security'
import {
  getSupabaseClient,
  MAX_PEOPLE_IMAGE_BYTES,
  PEOPLE_IMAGES_BUCKET,
} from './supabase'

export interface DesignationOption {
  value: DesignationTag
  icon: string
  en: string
  hi: string
}

export const DESIGNATION_OPTIONS: DesignationOption[] = [
  { value: 'pradhan', icon: '★', en: 'Gram Pradhan', hi: 'ग्राम प्रधान' },
  { value: 'teacher', icon: '🎓', en: 'Teacher', hi: 'शिक्षक' },
  { value: 'doctor', icon: '✚', en: 'Doctor / Health', hi: 'चिकित्सक' },
  { value: 'elder', icon: '✦', en: 'Village Elder', hi: 'सम्मानित व्यक्ति' },
  { value: 'farmer', icon: '✿', en: 'Farmer', hi: 'किसान' },
  { value: 'student', icon: '◈', en: 'Student', hi: 'विद्यार्थी' },
  { value: 'developer', icon: '⌘', en: 'Creator & Developer', hi: 'निर्माता एवं डेवलपर' },
  { value: 'member', icon: '●', en: 'Community Member', hi: 'ग्रामवासी' },
]

interface DbPersonRow {
  id: string
  name_en: string
  name_hi: string | null
  designation_tag: DesignationTag | null
  role_en: string
  role_hi: string | null
  message_en: string | null
  message_hi: string | null
  image_url: string | null
  image_path: string | null
  image_size_bytes: number | null
  is_default: boolean
  updated_at: string
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function fromRow(row: DbPersonRow): PersonCardData {
  const cleanNameEn = sanitizeText(row.name_en, 80)
  const cleanRoleEn = sanitizeText(row.role_en, 80)
  const cleanMsgEn = sanitizeText(row.message_en, 280)
  return {
    id: row.id,
    placeholder: false,
    isDefault: row.is_default,
    designationTag: row.designation_tag ?? 'member',
    photo: sanitizeImageUrl(row.image_url),
    imagePath: row.image_path,
    imageSizeBytes: row.image_size_bytes,
    name: {
      en: cleanNameEn,
      hi: sanitizeText(row.name_hi, 80) || cleanNameEn,
    },
    role: {
      en: cleanRoleEn,
      hi: sanitizeText(row.role_hi, 80) || cleanRoleEn,
    },
    message: {
      en: cleanMsgEn,
      hi: sanitizeText(row.message_hi, 280) || cleanMsgEn,
    },
    updatedAt: row.updated_at,
  }
}

export function validatePersonImage(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, or WebP images are allowed.'
  }
  if (file.size >= MAX_PEOPLE_IMAGE_BYTES) {
    return `Image is ${formatFileSize(file.size)}. Please choose an image smaller than 2 MB.`
  }
  return null
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export const PROTECTED_PERSON_ID = 'aditya-upadhyay'

export function isProtectedPerson(id: string): boolean {
  return id === PROTECTED_PERSON_ID
}

export function mergePeopleLists(
  defaults: PersonCardData[],
  stored: PersonCardData[],
): PersonCardData[] {
  const byId = new Map<string, PersonCardData>()
  for (const person of defaults) {
    byId.set(person.id, person)
  }
  for (const saved of stored) {
    // Never let stored/community entries overwrite the locked creator card
    if (isProtectedPerson(saved.id) && byId.has(PROTECTED_PERSON_ID)) continue
    byId.set(saved.id, saved)
  }
  // Keep default creator card (Aditya Upadhyay) pinned first
  const list = [...byId.values()]
  list.sort((a, b) => {
    if (a.id === PROTECTED_PERSON_ID) return -1
    if (b.id === PROTECTED_PERSON_ID) return 1
    if (Boolean(a.isDefault) !== Boolean(b.isDefault)) return a.isDefault ? -1 : 1
    return 0
  })
  return list
}

export async function fetchAllPeople(defaults: PersonCardData[]): Promise<{
  people: PersonCardData[]
  mode: 'supabase' | 'local'
}> {
  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    try {
      const { data, error } = await supabase
        .from('people')
        .select('*')
        .order('updated_at', { ascending: false })
      if (!error && data) {
        const stored = (data as DbPersonRow[]).map(fromRow)
        await writeCachedPeople(stored)
        return { people: mergePeopleLists(defaults, stored), mode: 'supabase' }
      }
    } catch {
      // Fall back to offline cache below
    }
  }

  const cached = await readCachedPeople()
  return { people: mergePeopleLists(defaults, cached), mode: 'local' }
}

export interface SavePersonInput {
  id: string
  isDefault?: boolean
  nameEn: string
  nameHi?: string
  designationTag: DesignationTag
  roleEn: string
  roleHi?: string
  messageEn?: string
  messageHi?: string
  imageFile?: File | null
  existingPhoto?: string | null
  existingImagePath?: string | null
  existingImageSizeBytes?: number | null
}

export async function savePersonRecord(input: SavePersonInput): Promise<{
  record: PersonCardData
  mode: 'supabase' | 'local'
}> {
  const safeId = sanitizeRecordId(input.id)
  if (isProtectedPerson(safeId)) {
    throw new Error('Aditya Upadhyay’s creator card is locked and cannot be edited.')
  }
  assertRateLimit({ key: 'person-save', maxAttempts: 6, windowMs: 60_000 }, 'person card save')
  const cleanNameEn = sanitizeText(input.nameEn, 80)
  const cleanNameHi = sanitizeText(input.nameHi, 80)
  const cleanRoleEn = sanitizeText(input.roleEn, 80)
  const cleanRoleHi = sanitizeText(input.roleHi, 80)
  const cleanMsgEn = sanitizeText(input.messageEn, 280)
  const cleanMsgHi = sanitizeText(input.messageHi, 280)

  if (!cleanNameEn || !cleanRoleEn) {
    throw new Error('Please enter a valid name and designation.')
  }

  let imageUrl = sanitizeImageUrl(input.existingPhoto)
  let imagePath = input.existingImagePath ?? null
  let imageSizeBytes = input.existingImageSizeBytes ?? null

  if (input.imageFile) {
    const validationError = validatePersonImage(input.imageFile)
    if (validationError) throw new Error(validationError)
    imageSizeBytes = input.imageFile.size
  }

  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    if (input.imageFile) {
      const ext =
        input.imageFile.type === 'image/png'
          ? 'png'
          : input.imageFile.type === 'image/webp'
            ? 'webp'
            : 'jpg'
      const nextPath = `${safeId}/${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(PEOPLE_IMAGES_BUCKET)
        .upload(nextPath, input.imageFile, {
          contentType: input.imageFile.type,
          upsert: true,
        })
      if (uploadError) {
        throw new Error(toSafeErrorMessage(uploadError, 'Image upload failed. Please try again.'))
      }

      const { data: urlData } = supabase.storage
        .from(PEOPLE_IMAGES_BUCKET)
        .getPublicUrl(nextPath)

      imageUrl = sanitizeImageUrl(urlData.publicUrl)
      imagePath = nextPath
    }

    const payload = {
      id: safeId,
      name_en: cleanNameEn,
      name_hi: cleanNameHi || null,
      designation_tag: input.designationTag,
      role_en: cleanRoleEn,
      role_hi: cleanRoleHi || null,
      message_en: cleanMsgEn || null,
      message_hi: cleanMsgHi || null,
      image_url: imageUrl,
      image_path: imagePath,
      image_size_bytes: imageSizeBytes,
      is_default: Boolean(input.isDefault),
    }

    const { data, error } = await supabase
      .from('people')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single()

    if (error) {
      throw new Error(toSafeErrorMessage(error, 'Could not save person card. Please try again.'))
    }

    const record = fromRow(data as DbPersonRow)
    await upsertCachedPerson(record)
    return { record, mode: 'supabase' }
  }

  // Offline / local fallback
  if (input.imageFile) {
    imageUrl = await fileToDataUrl(input.imageFile)
    imagePath = `local:${safeId}`
  }

  const record: PersonCardData = {
    id: safeId,
    placeholder: false,
    isDefault: Boolean(input.isDefault),
    designationTag: input.designationTag,
    photo: imageUrl,
    imagePath,
    imageSizeBytes,
    name: {
      en: cleanNameEn,
      hi: cleanNameHi || cleanNameEn,
    },
    role: {
      en: cleanRoleEn,
      hi: cleanRoleHi || cleanRoleEn,
    },
    message: {
      en: cleanMsgEn,
      hi: cleanMsgHi || cleanMsgEn,
    },
    updatedAt: new Date().toISOString(),
  }

  await upsertCachedPerson(record)
  return { record, mode: 'local' }
}

export async function removePersonRecord(person: PersonCardData): Promise<void> {
  if (isProtectedPerson(person.id)) {
    throw new Error('Aditya Upadhyay’s creator card is locked and cannot be deleted.')
  }
  assertRateLimit({ key: 'person-delete', maxAttempts: 6, windowMs: 60_000 }, 'delete')
  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    if (person.imagePath && !person.imagePath.startsWith('local:')) {
      await supabase.storage.from(PEOPLE_IMAGES_BUCKET).remove([person.imagePath])
    }
    const { error } = await supabase.from('people').delete().eq('id', person.id)
    if (error) {
      throw new Error(toSafeErrorMessage(error, 'Could not delete person card. Please try again.'))
    }
  }
  await deleteCachedPerson(person.id)
}
