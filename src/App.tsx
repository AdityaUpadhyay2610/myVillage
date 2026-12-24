import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import HouseEditorDrawer from './components/HouseEditorDrawer'
import type { MapModalController } from './components/map/MapModal'
import NellaChat from './components/NellaChat'
import NellaChatButton from './components/NellaChatButton'
import AboutSection from './components/sections/AboutSection'
import ContactFooter from './components/sections/ContactFooter'
import HeroSection from './components/sections/HeroSection'
import LoadingScreen from './components/sections/LoadingScreen'
import PeopleSection from './components/sections/PeopleSection'
import Topbar from './components/sections/Topbar'
import StreetViewModal from './components/StreetViewModal'
import type {
  ContactData,
  HouseRecord,
  LandmarksData,
  Language,
  NellaAction,
  OfflineProgress,
  PeopleData,
  PlaceType,
  StreetViewPhoto,
  VillageData,
  VillageLandmark,
} from './data'
import { extractOsmResidentialBuildings } from './lib/geo'
import {
  fetchAllHouses,
  isLandmarkRecord,
  LANDMARK_RECORD_PREFIX,
  landmarkRecordId,
  removeHouseRecord,
  saveHouseRecord,
} from './lib/housesApi'
import { downloadBasudewaOfflinePack } from './lib/offlineCache'

const MapModal = lazy(() => import('./components/map/MapModal'))

const fallbackLandmarks: LandmarksData = {
  notice: '',
  defaultView: {
    center: [83.98855, 25.72245],
    zoom: 15.85,
    pitch: 44,
    bearing: 0,
  },
  landmarks: [],
}

const initialOfflineProgress: OfflineProgress = {
  running: false,
  done: 0,
  total: 0,
  cachedBytes: 0,
}

function App() {
  const [language, setLanguage] = useState<Language>('en')
  const [landmarksData, setLandmarksData] = useState<LandmarksData>(fallbackLandmarks)
  const [villageData, setVillageData] = useState<VillageData | null>(null)
  const [peopleData, setPeopleData] = useState<PeopleData | null>(null)
  const [contactData, setContactData] = useState<ContactData | null>(null)
  const [savedHouses, setSavedHouses] = useState<HouseRecord[]>([])
  const [storageMode, setStorageMode] = useState<'supabase' | 'local'>('local')
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [scrolledPastHero, setScrolledPastHero] = useState(false)

  // Interactive panels
  const [mapOpen, setMapOpen] = useState(false)
  const [selectedLandmark, setSelectedLandmark] = useState<VillageLandmark | null>(null)
  const [editingHouse, setEditingHouse] = useState<{ record: HouseRecord; isNew: boolean } | null>(null)
  const [galleryOpen, setGalleryOpen] = useState<{ photos: StreetViewPhoto[]; index: number } | null>(null)
  const [nellaOpen, setNellaOpen] = useState(false)
  const [offlineProgress, setOfflineProgress] = useState<OfflineProgress>(initialOfflineProgress)

  const mapControllerRef = useRef<MapModalController | null>(null)
  const pendingActionRef = useRef<NellaAction | null>(null)

  // Load JSON datasets + Supabase/offline cached houses
  useEffect(() => {
    let mounted = true
    Promise.all([
      fetch('/data/landmarks.json').then((r) => {
        if (!r.ok) throw new Error('Landmarks unavailable')
        return r.json() as Promise<LandmarksData>
      }),
      fetch('/data/village.json')
        .then((r) => (r.ok ? (r.json() as Promise<VillageData>) : null))
        .catch(() => null),
      fetch('/data/people.json').then((r) => {
        if (!r.ok) throw new Error('People unavailable')
        return r.json() as Promise<PeopleData>
      }),
      fetch('/data/contact.json').then((r) => {
        if (!r.ok) throw new Error('Contact unavailable')
        return r.json() as Promise<ContactData>
      }),
      fetchAllHouses(),
    ])
      .then(([landmarks, village, people, contact, houseResult]) => {
        if (!mounted) return
        setLandmarksData(landmarks)
        setVillageData(village)
        setPeopleData(people)
        setContactData(contact)
        setSavedHouses(houseResult.houses)
        setStorageMode(houseResult.mode)
        setLoading(false)
      })
      .catch(() => {
        if (!mounted) return
        setLoadError(true)
        setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  // Online / Offline status listener
  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Track scroll past static hero
  useEffect(() => {
    const hero = document.getElementById('welcome')
    if (!hero) return
    const observer = new IntersectionObserver(
      ([entry]) => setScrolledPastHero(!entry.isIntersecting),
      { threshold: 0.15 },
    )
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  // Lock page scroll while fullscreen map is open
  useEffect(() => {
    document.body.style.overflow = mapOpen || galleryOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mapOpen, galleryOpen])

  // Split saved DB records into Family Houses vs Landmark (School / Temple) photos
  const familyHouses = useMemo(
    () => savedHouses.filter((record) => !isLandmarkRecord(record)),
    [savedHouses],
  )

  const landmarkMedia = useMemo(() => {
    const lookup: Record<string, HouseRecord> = {}
    for (const record of savedHouses) {
      if (isLandmarkRecord(record)) {
        lookup[record.id.slice(LANDMARK_RECORD_PREFIX.length)] = record
      }
    }
    return lookup
  }, [savedHouses])

  // Real OSM residential buildings excluding schools, temples, and shrines
  const osmBuildings = useMemo(
    () => extractOsmResidentialBuildings(villageData, landmarksData.landmarks),
    [villageData, landmarksData.landmarks],
  )

  const totalHouseCount = useMemo(
    () => new Set([...osmBuildings.map((b) => b.id), ...familyHouses.map((h) => h.id)]).size,
    [osmBuildings, familyHouses],
  )

  // Photos available in Street View photo/360° gallery (houses + temples + school)
  const streetPhotos = useMemo<StreetViewPhoto[]>(
    () =>
      savedHouses
        .filter((h) => Boolean(h.imageUrl))
        .map((h) => ({
          id: h.id,
          title: { en: h.familyName, hi: h.familyNameHi || h.familyName },
          imageUrl: h.imageUrl as string,
          lat: h.lat,
          lon: h.lon,
          is360: h.is360,
        })),
    [savedHouses],
  )

  const openMap = () => setMapOpen(true)
  const closeMap = () => {
    setMapOpen(false)
    setSelectedLandmark(null)
    setEditingHouse(null)
  }

  const handleSaveOffline = () => {
    if (offlineProgress.running) return
    void downloadBasudewaOfflinePack(setOfflineProgress)
  }

  const handleAddHouseAt = (lat: number, lon: number) => {
    const id = `community-${crypto.randomUUID()}`
    setSelectedLandmark(null)
    setEditingHouse({
      isNew: true,
      record: {
        id,
        lat,
        lon,
        familyName: '',
        familyNameHi: '',
        note: '',
        source: 'community',
        updatedAt: new Date().toISOString(),
      },
    })
  }

  const handleSelectHouse = (house: HouseRecord) => {
    const existsInSaved = savedHouses.some((item) => item.id === house.id)
    setEditingHouse({
      record: house,
      isNew: !existsInSaved,
    })
  }

  const handleSaveHouse = async (payload: {
    familyName: string
    familyNameHi: string
    note: string
    is360: boolean
    placeType: PlaceType
    addedBy: string
    imageFile: File | null
  }) => {
    if (!editingHouse) return
    const { record, mode } = await saveHouseRecord({
      id: editingHouse.record.id,
      lat: editingHouse.record.lat,
      lon: editingHouse.record.lon,
      familyName: payload.familyName,
      familyNameHi: payload.familyNameHi,
      note: payload.note,
      is360: payload.is360,
      placeType: payload.placeType,
      addedBy: payload.addedBy,
      source: editingHouse.record.source,
      imageFile: payload.imageFile,
      existingImageUrl: editingHouse.record.imageUrl,
      existingImagePath: editingHouse.record.imagePath,
      existingImageSizeBytes: editingHouse.record.imageSizeBytes,
    })
    setStorageMode(mode)
    setSavedHouses((prev) => [...prev.filter((h) => h.id !== record.id), record])
    setEditingHouse(null)
  }

  const handleDeleteHouse = async (house: HouseRecord) => {
    await removeHouseRecord(house)
    setSavedHouses((prev) => prev.filter((h) => h.id !== house.id))
    setEditingHouse(null)
  }

  // Save/replace image for a temple, shrine, or school while keeping its official name locked
  const handleUploadLandmarkPhoto = async (
    landmark: VillageLandmark,
    file: File,
    is360: boolean,
  ) => {
    const existing = landmarkMedia[landmark.id]
    const { record, mode } = await saveHouseRecord({
      id: landmarkRecordId(landmark.id),
      lat: landmark.lat,
      lon: landmark.lon,
      familyName: landmark.name.en,
      familyNameHi: landmark.name.hi,
      note: existing?.note ?? '',
      is360,
      source: 'community',
      imageFile: file,
      existingImageUrl: existing?.imageUrl,
      existingImagePath: existing?.imagePath,
      existingImageSizeBytes: existing?.imageSizeBytes,
    })
    setStorageMode(mode)
    setSavedHouses((prev) => [...prev.filter((h) => h.id !== record.id), record])
  }

  const handleRemoveLandmarkPhoto = async (record: HouseRecord) => {
    await removeHouseRecord(record)
    setSavedHouses((prev) => prev.filter((h) => h.id !== record.id))
  }

  const runControllerAction = (action: NellaAction, ctrl: MapModalController) => {
    if (action.type === 'fly_landmark') ctrl.flyToLandmark(action.landmarkId)
    else if (action.type === 'fly_house') ctrl.flyToHouse(action.houseId)
    else if (action.type === 'locate_user') ctrl.toggleGps()
    else if (action.type === 'toggle_street_view') ctrl.toggleStreetView()
    else if (action.type === 'toggle_3d') ctrl.toggle3D()
    else if (action.type === 'toggle_add_house') ctrl.toggleAddHouse()
    else if (action.type === 'save_offline') ctrl.saveOffline()
  }

  const handleNellaAction = (action: NellaAction) => {
    if (action.type === 'open_map') {
      openMap()
      return
    }
    if (!mapOpen) {
      pendingActionRef.current = action
      openMap()
      return
    }
    if (mapControllerRef.current) {
      runControllerAction(action, mapControllerRef.current)
    } else {
      pendingActionRef.current = action
    }
  }

  const registerController = (ctrl: MapModalController) => {
    mapControllerRef.current = ctrl
    if (pendingActionRef.current) {
      const queued = pendingActionRef.current
      pendingActionRef.current = null
      window.setTimeout(() => runControllerAction(queued, ctrl), 450)
    }
  }

  const isHindi = language === 'hi'

  return (
    <main className={`app-shell${mapOpen ? ' map-modal-open' : ''}`}>
      {loading && <LoadingScreen language={language} />}

      {!mapOpen && (
        <Topbar
          language={language}
          scrolledPastHero={scrolledPastHero}
          onChangeLanguage={setLanguage}
          onOpenMap={openMap}
        />
      )}

      <HeroSection
        loading={loading}
        language={language}
        defaultView={landmarksData.defaultView}
        landmarks={landmarksData.landmarks}
        osmBuildings={osmBuildings}
        savedHouses={familyHouses}
        onOpenMap={openMap}
        onScrollToAbout={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })}
      />

      <AboutSection
        language={language}
        landmarkCount={landmarksData.landmarks.length || 8}
        houseCount={totalHouseCount}
      />

      <PeopleSection language={language} peopleData={peopleData} />

      <ContactFooter language={language} contactData={contactData} onOpenMap={openMap} />

      {mapOpen && (
        <Suspense fallback={<div className="map-modal map-modal-loading">{isHindi ? 'नक्शा लोड हो रहा है…' : 'Loading map…'}</div>}>
          <MapModal
            defaultView={landmarksData.defaultView}
            landmarks={landmarksData.landmarks}
            osmBuildings={osmBuildings}
            savedHouses={familyHouses}
            landmarkMedia={landmarkMedia}
            language={language}
            isOnline={isOnline}
            storageMode={storageMode}
            offlineProgress={offlineProgress}
            selectedLandmark={selectedLandmark}
            activeHouseId={editingHouse?.record.id ?? null}
            photoCount={streetPhotos.length}
            onSelectLandmark={(lm) => {
              setSelectedLandmark(lm)
              if (lm) setEditingHouse(null)
            }}
            onSelectHouse={handleSelectHouse}
            onAddHouseAt={handleAddHouseAt}
            onUploadLandmarkPhoto={handleUploadLandmarkPhoto}
            onRemoveLandmarkPhoto={handleRemoveLandmarkPhoto}
            onViewLandmarkPhoto={(_lm, record) => {
              const idx = streetPhotos.findIndex((p) => p.id === record.id)
              if (idx >= 0) setGalleryOpen({ photos: streetPhotos, index: idx })
            }}
            onOpenPhotoGallery={() => {
              if (streetPhotos.length) setGalleryOpen({ photos: streetPhotos, index: 0 })
            }}
            onSaveOffline={handleSaveOffline}
            onClose={closeMap}
            onRegisterController={registerController}
          />
        </Suspense>
      )}

      {editingHouse && (
        <HouseEditorDrawer
          key={editingHouse.record.id}
          house={editingHouse.record}
          isNew={editingHouse.isNew}
          language={language}
          storageMode={storageMode}
          onSave={handleSaveHouse}
          onDelete={handleDeleteHouse}
          onViewPhoto={(house) => {
            const idx = streetPhotos.findIndex((p) => p.id === house.id)
            if (idx >= 0) setGalleryOpen({ photos: streetPhotos, index: idx })
          }}
          onClose={() => setEditingHouse(null)}
        />
      )}

      {galleryOpen && (
        <StreetViewModal
          photos={galleryOpen.photos}
          initialIndex={galleryOpen.index}
          language={language}
          onClose={() => setGalleryOpen(null)}
        />
      )}

      {nellaOpen && (
        <NellaChat
          language={language}
          landmarks={landmarksData.landmarks}
          houses={familyHouses}
          mapOpen={mapOpen}
          onExecuteAction={handleNellaAction}
          onClose={() => setNellaOpen(false)}
        />
      )}

      <NellaChatButton
        language={language}
        isOpen={nellaOpen}
        onClick={() => setNellaOpen((v) => !v)}
      />

      {loadError && (
        <div className="load-error">
          {isHindi
            ? 'नक्शा डेटा लोड नहीं हुआ। कृपया पृष्ठ रीफ़्रेश करें।'
            : 'Map data could not be loaded. Refresh to try again.'}
        </div>
      )}
    </main>
  )
}

export default App
