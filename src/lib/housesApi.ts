import type { HouseRecord, PlaceType } from '../data'
import {
  deleteCachedHouse,
  readCachedHouses,
  upsertCachedHouse,
  writeCachedHouses,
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
  HOUSE_IMAGES_BUCKET,
  isSupabaseConfigured,
  MAX_IMAGE_BYTES,
} from './supabase'

interface DbHouseRow {
  id: string
  lat: number
  lon: number
  family_name: string
  family_name_hi: string | null
  note: string | null
  image_url: string | null
  image_path: string | null
  image_size_bytes: number | null
  is_360: boolean
  place_type?: PlaceType | null
  added_by?: string | null
  source: 'osm' | 'community'
  updated_at: string
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function fromRow(row: DbHouseRow): HouseRecord {
  return {
    id: row.id,
    lat: row.lat,
    lon: row.lon,
    familyName: sanitizeText(row.family_name, 80),
    familyNameHi: row.family_name_hi ? sanitizeText(row.family_name_hi, 80) : null,
    note: row.note ? sanitizeText(row.note, 300) : null,
    imageUrl: sanitizeImageUrl(row.image_url),
    imagePath: row.image_path,
    imageSizeBytes: row.image_size_bytes,
    is360: row.is_360,
    placeType: row.place_type ?? 'house',
    addedBy: row.added_by ? sanitizeText(row.added_by, 80) : null,
    source: row.source,
    updatedAt: row.updated_at,
  }
}

export function validateHouseImage(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, or WebP images are allowed.'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2)
    return `Image is ${mb} MB. Maximum allowed size is 5.00 MB.`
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

export async function fetchAllHouses(): Promise<{
  houses: HouseRecord[]
  mode: 'supabase' | 'local'
}> {
  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    try {
      const { data, error } = await supabase
        .from('houses')
        .select('*')
        .order('updated_at', { ascending: false })
      if (!error && data) {
        const houses = (data as DbHouseRow[]).map(fromRow)
        await writeCachedHouses(houses)
        return { houses, mode: 'supabase' }
      }
    } catch {
      // Fall back to offline cache below
    }
  }

  const cached = await readCachedHouses()
  return { houses: cached, mode: isSupabaseConfigured ? 'local' : 'local' }
}

export interface SaveHouseInput {
  id: string
  lat: number
  lon: number
  familyName: string
  familyNameHi?: string
  note?: string
  is360?: boolean
  placeType?: PlaceType
  addedBy?: string
  source: 'osm' | 'community'
  imageFile?: File | null
  existingImageUrl?: string | null
  existingImagePath?: string | null
  existingImageSizeBytes?: number | null
}

export async function saveHouseRecord(input: SaveHouseInput): Promise<{
  record: HouseRecord
  mode: 'supabase' | 'local'
}> {
  assertRateLimit({ key: 'house-save', maxAttempts: 8, windowMs: 60_000 }, 'save')

  const safeId = sanitizeRecordId(input.id)
  const cleanName = sanitizeText(input.familyName, 80)
  const cleanNameHi = sanitizeText(input.familyNameHi, 80)
  const cleanNote = sanitizeText(input.note, 300)
  const cleanAddedBy = sanitizeText(input.addedBy, 80)

  if (!cleanName) throw new Error('Please enter a valid name.')

  let imageUrl = sanitizeImageUrl(input.existingImageUrl)
  let imagePath = input.existingImagePath ?? null
  let imageSizeBytes = input.existingImageSizeBytes ?? null

  if (input.imageFile) {
    const validationError = validateHouseImage(input.imageFile)
    if (validationError) throw new Error(validationError)
    imageSizeBytes = input.imageFile.size
  }

  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    if (input.imageFile) {
      const ext = input.imageFile.type === 'image/png' ? 'png' : input.imageFile.type === 'image/webp' ? 'webp' : 'jpg'
      const nextPath = `${safeId}/${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from(HOUSE_IMAGES_BUCKET)
        .upload(nextPath, input.imageFile, {
          contentType: input.imageFile.type,
          upsert: true,
        })
      if (uploadError) {
        throw new Error(toSafeErrorMessage(uploadError, 'Image upload failed. Please try again.'))
      }

      const { data: urlData } = supabase.storage
        .from(HOUSE_IMAGES_BUCKET)
        .getPublicUrl(nextPath)

      imageUrl = sanitizeImageUrl(urlData.publicUrl)
      imagePath = nextPath
    }

    const placeType: PlaceType = input.placeType ?? 'house'
    const addedBy = cleanAddedBy || null

    const basePayload = {
      id: safeId,
      lat: input.lat,
      lon: input.lon,
      family_name: cleanName,
      family_name_hi: cleanNameHi || null,
      note: cleanNote || null,
      image_url: imageUrl,
      image_path: imagePath,
      image_size_bytes: imageSizeBytes,
      is_360: Boolean(input.is360),
      source: input.source,
    }

    let { data, error } = await supabase
      .from('houses')
      .upsert(
        { ...basePayload, place_type: placeType, added_by: addedBy },
        { onConflict: 'id' },
      )
      .select('*')
      .single()

    // Graceful fallback if remote Supabase table hasn't run the ALTER TABLE migration yet
    if (error && /place_type|added_by|schema cache|column/i.test(error.message)) {
      const retry = await supabase
        .from('houses')
        .upsert(basePayload, { onConflict: 'id' })
        .select('*')
        .single()
      data = retry.data
      error = retry.error
    }

    if (error) {
      throw new Error(toSafeErrorMessage(error, 'Could not save place label. Please try again.'))
    }

    const record: HouseRecord = {
      ...fromRow(data as DbHouseRow),
      placeType: (data as DbHouseRow).place_type ?? placeType,
      addedBy: (data as DbHouseRow).added_by ?? addedBy,
    }
    await upsertCachedHouse(record)
    return { record, mode: 'supabase' }
  }

  // Offline / local fallback (works immediately without Supabase credentials)
  if (input.imageFile) {
    imageUrl = await fileToDataUrl(input.imageFile)
    imagePath = `local:${safeId}`
  }

  const record: HouseRecord = {
    id: safeId,
    lat: input.lat,
    lon: input.lon,
    familyName: cleanName,
    familyNameHi: cleanNameHi || null,
    note: cleanNote || null,
    imageUrl,
    imagePath,
    imageSizeBytes,
    is360: Boolean(input.is360),
    placeType: input.placeType ?? 'house',
    addedBy: cleanAddedBy || null,
    source: input.source,
    updatedAt: new Date().toISOString(),
  }

  await upsertCachedHouse(record)
  return { record, mode: 'local' }
}

export async function removeHouseRecord(house: HouseRecord): Promise<void> {
  assertRateLimit({ key: 'house-delete', maxAttempts: 8, windowMs: 60_000 }, 'delete')
  const supabase = getSupabaseClient()
  if (supabase && navigator.onLine) {
    if (house.imagePath && !house.imagePath.startsWith('local:')) {
      await supabase.storage.from(HOUSE_IMAGES_BUCKET).remove([house.imagePath])
    }
    const { error } = await supabase.from('houses').delete().eq('id', house.id)
    if (error) {
      throw new Error(toSafeErrorMessage(error, 'Could not delete place label. Please try again.'))
    }
  }
  await deleteCachedHouse(house.id)
}

export const LANDMARK_RECORD_PREFIX = 'landmark-'

export function landmarkRecordId(landmarkId: string): string {
  return `${LANDMARK_RECORD_PREFIX}${landmarkId}`
}

export function isLandmarkRecord(record: Pick<HouseRecord, 'id'>): boolean {
  return record.id.startsWith(LANDMARK_RECORD_PREFIX)
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

/**
 * Subscribes to live Supabase Realtime changes on `public.houses` so that
 * whenever a temple, school, or house image is uploaded, replaced, or removed
 * from any device, the Gallery & Map update immediately.
 */
export function subscribeToHouseChanges(
  onChange: () => void,
): () => void {
  const supabase = getSupabaseClient()
  if (!supabase) return () => undefined

  const channel = supabase
    .channel('basudewa-houses-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'houses' },
      () => {
        onChange()
      },
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}
