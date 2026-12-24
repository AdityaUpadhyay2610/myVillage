import type { HouseRecord, OfflineProgress, PersonCardData } from '../data'
import { generateBasudewaTileUrls } from './geo'

const DB_NAME = 'basudewa-offline-db'
const DB_VERSION = 2
const HOUSES_STORE = 'houses'
const PEOPLE_STORE = 'people'
const TILE_CACHE_NAME = 'basudewa-tiles-v2'
const LOCAL_FALLBACK_KEY = 'basudewa-houses-cache-v1'
const LOCAL_PEOPLE_FALLBACK_KEY = 'basudewa-people-cache-v1'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(HOUSES_STORE)) {
        db.createObjectStore(HOUSES_STORE, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(PEOPLE_STORE)) {
        db.createObjectStore(PEOPLE_STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readCachedHouses(): Promise<HouseRecord[]> {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(HOUSES_STORE, 'readonly')
      const req = tx.objectStore(HOUSES_STORE).getAll()
      req.onsuccess = () => resolve((req.result as HouseRecord[]) ?? [])
      req.onerror = () => reject(req.error)
    })
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_KEY)
      return raw ? (JSON.parse(raw) as HouseRecord[]) : []
    } catch {
      return []
    }
  }
}

export async function writeCachedHouses(houses: HouseRecord[]): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HOUSES_STORE, 'readwrite')
      const store = tx.objectStore(HOUSES_STORE)
      store.clear()
      for (const house of houses) {
        store.put(house)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    try {
      localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(houses))
    } catch {
      // Ignore quota errors on fallback storage
    }
  }
}

export async function upsertCachedHouse(house: HouseRecord): Promise<void> {
  const current = await readCachedHouses()
  const next = [...current.filter((item) => item.id !== house.id), house]
  await writeCachedHouses(next)
}

export async function deleteCachedHouse(id: string): Promise<void> {
  const current = await readCachedHouses()
  await writeCachedHouses(current.filter((item) => item.id !== id))
}

export async function readCachedPeople(): Promise<PersonCardData[]> {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PEOPLE_STORE, 'readonly')
      const req = tx.objectStore(PEOPLE_STORE).getAll()
      req.onsuccess = () => resolve((req.result as PersonCardData[]) ?? [])
      req.onerror = () => reject(req.error)
    })
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_PEOPLE_FALLBACK_KEY)
      return raw ? (JSON.parse(raw) as PersonCardData[]) : []
    } catch {
      return []
    }
  }
}

export async function writeCachedPeople(people: PersonCardData[]): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PEOPLE_STORE, 'readwrite')
      const store = tx.objectStore(PEOPLE_STORE)
      store.clear()
      for (const person of people) {
        store.put(person)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    try {
      localStorage.setItem(LOCAL_PEOPLE_FALLBACK_KEY, JSON.stringify(people))
    } catch {
      // Ignore quota errors on fallback storage
    }
  }
}

export async function upsertCachedPerson(person: PersonCardData): Promise<void> {
  const current = await readCachedPeople()
  const next = [...current.filter((item) => item.id !== person.id), person]
  await writeCachedPeople(next)
}

export async function deleteCachedPerson(id: string): Promise<void> {
  const current = await readCachedPeople()
  await writeCachedPeople(current.filter((item) => item.id !== id))
}

export async function downloadBasudewaOfflinePack(
  onProgress: (progress: OfflineProgress) => void,
): Promise<OfflineProgress> {
  if (!('caches' in window)) {
    const status: OfflineProgress = {
      running: false,
      done: 0,
      total: 0,
      cachedBytes: 0,
      error: 'Cache Storage is unavailable in this browser.',
    }
    onProgress(status)
    return status
  }

  const urls = generateBasudewaTileUrls(14, 17)
  const cache = await caches.open(TILE_CACHE_NAME)
  let done = 0
  let cachedBytes = 0

  onProgress({ running: true, done: 0, total: urls.length, cachedBytes: 0 })

  const batchSize = 6
  for (let i = 0; i < urls.length; i += batchSize) {
    const slice = urls.slice(i, i + batchSize)
    await Promise.all(
      slice.map(async (url) => {
        try {
          const existing = await cache.match(url)
          if (existing) {
            const blob = await existing.clone().blob()
            cachedBytes += blob.size
          } else {
            const response = await fetch(url)
            if (response.ok) {
              const copy = response.clone()
              const blob = await response.blob()
              cachedBytes += blob.size
              await cache.put(url, copy)
            }
          }
        } catch {
          // Skip individual tile errors while offline/flaky
        } finally {
          done += 1
          onProgress({ running: true, done, total: urls.length, cachedBytes })
        }
      }),
    )
  }

  const finalStatus: OfflineProgress = {
    running: false,
    done,
    total: urls.length,
    cachedBytes,
    completed: done > 0,
  }
  onProgress(finalStatus)
  return finalStatus
}

export function registerOfflineServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  if (import.meta.env.DEV) return
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
