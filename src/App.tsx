import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import HouseEditorDrawer from './components/HouseEditorDrawer'
import type { MapModalController } from './components/map/MapModal'
import NellaChat from './components/NellaChat'
import NellaChatButton from './components/NellaChatButton'
import PersonEditorModal from './components/PersonEditorModal'
import AboutSection from './components/sections/AboutSection'
import ContactFooter from './components/sections/ContactFooter'
import GallerySection from './components/sections/GallerySection'
import HeroSection from './components/sections/HeroSection'
import LoadingScreen from './components/sections/LoadingScreen'
import PeopleSection from './components/sections/PeopleSection'
import Topbar from './components/sections/Topbar'
import StreetViewModal from './components/StreetViewModal'
import type {
  ContactData,
  DesignationTag,
  HouseRecord,
  LandmarksData,
  Language,
  NellaAction,
  OfflineProgress,
  PeopleData,
  PersonCardData,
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
  subscribeToHouseChanges,
} from './lib/housesApi'
import { downloadBasudewaOfflinePack } from './lib/offlineCache'
import {
  fetchAllPeople,
  isProtectedPerson,
  mergePeopleLists,
  removePersonRecord,
  savePersonRecord,
} from './lib/peopleApi'
import { recordAndFetchVisits } from './lib/visitsApi'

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
  const [peopleList, setPeopleList] = useState<PersonCardData[]>([])
  const [peopleDefaults, setPeopleDefaults] = useState<PersonCardData[]>([])
  const [editingPerson, setEditingPerson] = useState<{ person: PersonCardData | null } | null>(null)
  const [peopleStorageMode, setPeopleStorageMode] = useState<'supabase' | 'local'>('local')
  const [visitCount, setVisitCount] = useState<number | null>(null)
  const [galleryRefreshing, setGalleryRefreshing] = useState(false)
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
      .then(async ([landmarks, village, people, contact, houseResult]) => {
        if (!mounted) return
        setLandmarksData(landmarks)
        setVillageData(village)
        setPeopleDefaults(people.people)
        setContactData(contact)
        setSavedHouses(houseResult.houses)
        setStorageMode(houseResult.mode)
        const peopleResult = await fetchAllPeople(people.people)
        if (!mounted) return
        setPeopleList(peopleResult.people)
        setPeopleStorageMode(peopleResult.mode)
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

  // Privacy-safe visitor counter (counts at most once per tab session, no PII stored)
  useEffect(() => {
    let mounted = true
    void recordAndFetchVisits().then((result) => {
      if (mounted) setVisitCount(result.count)
    })
    return () => {
      mounted = false
    }
  }, [])

  // Realtime DB sync: whenever any temple, school, or house image changes in Supabase,
  // re-fetch immediately so the Gallery & Map replace the image automatically.
  useEffect(() => {
    const syncLatest = () => {
      void fetchAllHouses().then((result) => {
        setSavedHouses(result.houses)
        setStorageMode(result.mode)
      })
    }
    const unsubscribe = subscribeToHouseChanges(syncLatest)
    return () => unsubscribe()
  }, [])

  const handleRefreshGallery = () => {
    setGalleryRefreshing(true)
    void fetchAllHouses()
      .then((result) => {
        setSavedHouses(result.houses)
        setStorageMode(result.mode)
      })
      .finally(() => setGalleryRefreshing(false))
  }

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

  // Lock page scroll while fullscreen map, gallery, or person editor modal is open
  useEffect(() => {
    document.body.style.overflow = mapOpen || galleryOpen || editingPerson ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mapOpen, galleryOpen, editingPerson])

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

  // Update photo for a community-added temple or school while keeping its name & type
  const handleUploadCommunityPhoto = async (record: HouseRecord, file: File) => {
    const { record: updated, mode } = await saveHouseRecord({
      id: record.id,
      lat: record.lat,
      lon: record.lon,
      familyName: record.familyName,
      familyNameHi: record.familyNameHi ?? '',
      note: record.note ?? '',
      is360: Boolean(record.is360),
      placeType: record.placeType ?? 'temple',
      addedBy: record.addedBy ?? '',
      source: record.source,
      imageFile: file,
      existingImageUrl: record.imageUrl,
      existingImagePath: record.imagePath,
      existingImageSizeBytes: record.imageSizeBytes,
    })
    setStorageMode(mode)
    setSavedHouses((prev) => [...prev.filter((h) => h.id !== updated.id), updated])
  }

  const handleSavePerson = async (payload: {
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
  }) => {
    if (isProtectedPerson(payload.id)) {
      setEditingPerson(null)
      return
    }
    const { record, mode } = await savePersonRecord(payload)
    setPeopleStorageMode(mode)
    setPeopleList((prev) => {
      const updated = [...prev.filter((item) => item.id !== record.id), record]
      return mergePeopleLists(peopleDefaults, updated)
    })
    setEditingPerson(null)
  }

  const handleDeletePerson = async (person: PersonCardData) => {
    if (isProtectedPerson(person.id)) return
    await removePersonRecord(person)
    setPeopleList((prev) => prev.filter((item) => item.id !== person.id))
    setEditingPerson(null)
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
        visitCount={visitCount}
        onOpenMap={openMap}
        onScrollToAbout={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })}
      />

      <AboutSection
        language={language}
        landmarkCount={landmarksData.landmarks.length || 8}
        houseCount={totalHouseCount}
      />

      <GallerySection
        language={language}
        landmarks={landmarksData.landmarks}
        landmarkMedia={landmarkMedia}
        communityPlaces={familyHouses}
        storageMode={storageMode}
        refreshing={galleryRefreshing}
        onRefresh={handleRefreshGallery}
        onUploadLandmarkPhoto={handleUploadLandmarkPhoto}
        onUploadCommunityPhoto={handleUploadCommunityPhoto}
        onViewPhoto={(record) => {
          const idx = streetPhotos.findIndex((p) => p.id === record.id)
          if (idx >= 0) setGalleryOpen({ photos: streetPhotos, index: idx })
        }}
        onLocateLandmark={(landmark) => {
          handleNellaAction({
            type: 'fly_landmark',
            landmarkId: landmark.id,
            label: landmark.name.en,
          })
        }}
        onLocateCommunityPlace={(record) => {
          handleNellaAction({
            type: 'fly_house',
            houseId: record.id,
            label: record.familyName,
          })
        }}
      />

      <PeopleSection
        language={language}
        people={peopleList}
        onAddPerson={() => setEditingPerson({ person: null })}
        onEditPerson={(person) => {
          if (isProtectedPerson(person.id)) return
          setEditingPerson({ person })
        }}
      />

      <ContactFooter
        language={language}
        contactData={contactData}
        visitCount={visitCount}
        onOpenMap={openMap}
      />

      {editingPerson && (
        <PersonEditorModal
          key={editingPerson.person?.id ?? 'new-person'}
          person={editingPerson.person}
          language={language}
          storageMode={peopleStorageMode}
          onSave={handleSavePerson}
          onDelete={handleDeletePerson}
          onClose={() => setEditingPerson(null)}
        />
      )}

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
