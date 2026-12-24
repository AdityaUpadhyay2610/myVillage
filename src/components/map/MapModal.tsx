import { useEffect, useRef, useState } from 'react'
import type {
  ActiveRoute,
  HouseRecord,
  Language,
  MapViewConfig,
  OfflineProgress,
  OsmBuildingNode,
  RoutePoint,
  TravelMode,
  UserLocation,
  VillageLandmark,
} from '../../data'
import { BASUDEWA_DESTINATION, fetchRouteToDestination } from '../../lib/routingApi'
import LandmarkStoryCard from './LandmarkStoryCard'
import MapLandmarkBar from './MapLandmarkBar'
import MapLayerControls from './MapLayerControls'
import MapLocationControl from './MapLocationControl'
import MapToolbar from './MapToolbar'
import MapZoomControls from './MapZoomControls'
import NavigationPanel from './NavigationPanel'
import StreetViewControls from './StreetViewControls'
import VillageSatelliteMap, { type SatelliteMapHandle } from './VillageSatelliteMap'

export interface MapModalController {
  flyToLandmark: (landmarkId: string) => void
  flyToHouse: (houseId: string) => void
  toggleGps: () => void
  toggleStreetView: () => void
  toggle3D: () => void
  toggleAddHouse: () => void
  saveOffline: () => void
}

interface MapModalProps {
  defaultView: MapViewConfig
  landmarks: VillageLandmark[]
  osmBuildings: OsmBuildingNode[]
  savedHouses: HouseRecord[]
  landmarkMedia: Record<string, HouseRecord>
  language: Language
  isOnline: boolean
  storageMode: 'supabase' | 'local'
  offlineProgress: OfflineProgress
  selectedLandmark: VillageLandmark | null
  activeHouseId: string | null
  photoCount: number
  onSelectLandmark: (landmark: VillageLandmark | null) => void
  onSelectHouse: (house: HouseRecord) => void
  onAddHouseAt: (lat: number, lon: number) => void
  onUploadLandmarkPhoto: (landmark: VillageLandmark, file: File, is360: boolean) => Promise<void>
  onRemoveLandmarkPhoto: (record: HouseRecord) => Promise<void>
  onViewLandmarkPhoto: (landmark: VillageLandmark, record: HouseRecord) => void
  onOpenPhotoGallery: () => void
  onSaveOffline: () => void
  onClose: () => void
  onRegisterController?: (ctrl: MapModalController) => void
}

export default function MapModal({
  defaultView,
  landmarks,
  osmBuildings,
  savedHouses,
  landmarkMedia,
  language,
  isOnline,
  storageMode,
  offlineProgress,
  selectedLandmark,
  activeHouseId,
  photoCount,
  onSelectLandmark,
  onSelectHouse,
  onAddHouseAt,
  onUploadLandmarkPhoto,
  onRemoveLandmarkPhoto,
  onViewLandmarkPhoto,
  onOpenPhotoGallery,
  onSaveOffline,
  onClose,
  onRegisterController,
}: MapModalProps) {
  const mapRef = useRef<SatelliteMapHandle | null>(null)
  const watchIdRef = useRef<number | null>(null)
  const [is3D, setIs3D] = useState(true)
  const [showBuildings3D, setShowBuildings3D] = useState(true)
  const [showHouseLabels, setShowHouseLabels] = useState(true)
  const [addHouseMode, setAddHouseMode] = useState(false)
  const [streetViewMode, setStreetViewMode] = useState(false)
  const [tracking, setTracking] = useState(false)
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)

  // All-India navigation / routing state
  const [navOpen, setNavOpen] = useState(false)
  const [routeOrigin, setRouteOrigin] = useState<RoutePoint | null>(null)
  const [routeDestination, setRouteDestination] = useState<RoutePoint>(BASUDEWA_DESTINATION)
  const [travelMode, setTravelMode] = useState<TravelMode>('driving')
  const [activeRoute, setActiveRoute] = useState<ActiveRoute | null>(null)
  const [loadingRoute, setLoadingRoute] = useState(false)
  const [routeError, setRouteError] = useState<string | null>(null)
  const isHindi = language === 'hi'

  const computeRoute = async (origin: RoutePoint, dest: RoutePoint, mode: TravelMode) => {
    setLoadingRoute(true)
    setRouteError(null)
    try {
      const route = await fetchRouteToDestination(origin, dest, mode)
      setActiveRoute(route)
      setStreetViewMode(false)
      setIs3D(false)
      mapRef.current?.fitRouteBounds(route.coordinates)
    } catch {
      setRouteError(isHindi ? 'मार्ग नहीं मिल सका। कृपया फिर प्रयास करें।' : 'Could not calculate route. Please try again.')
    } finally {
      setLoadingRoute(false)
    }
  }

  const handleSelectOrigin = (point: RoutePoint) => {
    setRouteOrigin(point)
    void computeRoute(point, routeDestination, travelMode)
  }

  const handleSelectDestination = (point: RoutePoint) => {
    setRouteDestination(point)
    if (routeOrigin) {
      void computeRoute(routeOrigin, point, travelMode)
    } else {
      mapRef.current?.flyToPoint(point.lat, point.lon, 17.2)
    }
  }

  const handleChangeTravelMode = (mode: TravelMode) => {
    setTravelMode(mode)
    if (routeOrigin) {
      void computeRoute(routeOrigin, routeDestination, mode)
    }
  }

  const handleRequestGpsOrigin = () => {
    if (userLocation) {
      const pt: RoutePoint = {
        lat: userLocation.lat,
        lon: userLocation.lon,
        label: isHindi ? 'मेरी लाइव स्थिति (GPS)' : 'My live GPS location',
      }
      handleSelectOrigin(pt)
      return
    }
    if (!('geolocation' in navigator)) {
      setRouteError(isHindi ? 'ब्राउज़र GPS समर्थन नहीं करता' : 'GPS not supported in this browser')
      return
    }
    setLoadingRoute(true)
    setRouteError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const loc: UserLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy,
          heading: position.coords.heading,
          timestamp: position.timestamp,
        }
        setUserLocation(loc)
        setTracking(true)
        const pt: RoutePoint = {
          lat: loc.lat,
          lon: loc.lon,
          label: isHindi ? 'मेरी लाइव स्थिति (GPS)' : 'My live GPS location',
        }
        setRouteOrigin(pt)
        void computeRoute(pt, routeDestination, travelMode)
      },
      (error) => {
        setLoadingRoute(false)
        setRouteError(
          error.code === error.PERMISSION_DENIED
            ? isHindi ? 'लोकेशन अनुमति दें या ऊपर अपना शहर खोजें।' : 'Allow GPS permission or search your city above.'
            : isHindi ? 'लाइव लोकेशन नहीं मिला — ऊपर अपना शहर चुनें।' : 'Could not fetch GPS — pick your city above.',
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    )
  }

  const handleClearRoute = () => {
    setActiveRoute(null)
    setRouteOrigin(null)
    setRouteError(null)
    setIs3D(true)
    mapRef.current?.resetView()
  }

  const handleNavigateToLandmark = (landmark: VillageLandmark) => {
    const dest: RoutePoint = {
      lat: landmark.lat,
      lon: landmark.lon,
      label: isHindi ? landmark.name.hi : landmark.name.en,
    }
    setRouteDestination(dest)
    onSelectLandmark(null)
    setNavOpen(true)
    if (routeOrigin) {
      void computeRoute(routeOrigin, dest, travelMode)
    } else if (userLocation) {
      const originPt: RoutePoint = {
        lat: userLocation.lat,
        lon: userLocation.lon,
        label: isHindi ? 'मेरी लाइव स्थिति (GPS)' : 'My live GPS location',
      }
      setRouteOrigin(originPt)
      void computeRoute(originPt, dest, travelMode)
    }
  }

  const stopTracking = () => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    setTracking(false)
  }

  const toggleTracking = () => {
    if (tracking) {
      stopTracking()
      setUserLocation(null)
      setGpsError(null)
      return
    }
    if (!('geolocation' in navigator)) {
      setGpsError(isHindi ? 'ब्राउज़र GPS समर्थन नहीं करता' : 'GPS not supported in this browser')
      return
    }
    setGpsError(null)
    setTracking(true)
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const next: UserLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy,
          heading: position.coords.heading,
          timestamp: position.timestamp,
        }
        setUserLocation(next)
        setGpsError(null)
        mapRef.current?.flyToPoint(next.lat, next.lon, 17.8)
      },
      (error) => {
        stopTracking()
        setGpsError(
          error.code === error.PERMISSION_DENIED
            ? isHindi ? 'लोकेशन अनुमति अस्वीकृत' : 'Location permission denied'
            : isHindi ? 'लाइव लोकेशन नहीं मिला' : 'Could not get live location',
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    )
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (streetViewMode) {
          setStreetViewMode(false)
          mapRef.current?.exitStreetView()
        } else if (addHouseMode) {
          setAddHouseMode(false)
        } else if (navOpen) {
          setNavOpen(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
    }
  }, [onClose, streetViewMode, addHouseMode, navOpen])

  const handleToggle3D = () => {
    const next = !is3D
    setIs3D(next)
    setStreetViewMode(false)
    mapRef.current?.setTilt3D(next)
  }

  const handleToggleStreetView = () => {
    const next = !streetViewMode
    setStreetViewMode(next)
    setAddHouseMode(false)
    if (next) {
      mapRef.current?.enterStreetView(selectedLandmark?.lat, selectedLandmark?.lon)
    } else {
      mapRef.current?.exitStreetView()
    }
  }

  const handleOpenLandmarkStreetView = (landmark: VillageLandmark) => {
    setStreetViewMode(true)
    setAddHouseMode(false)
    onSelectLandmark(null)
    mapRef.current?.enterStreetView(landmark.lat, landmark.lon)
  }

  // Expose actions so Nella chatbot can control the live map directly
  useEffect(() => {
    onRegisterController?.({
      flyToLandmark: (landmarkId: string) => {
        const lm = landmarks.find((item) => item.id === landmarkId)
        if (!lm) return
        setStreetViewMode(false)
        onSelectLandmark(lm)
        mapRef.current?.flyToPoint(lm.lat, lm.lon, 17.5)
      },
      flyToHouse: (houseId: string) => {
        const house = savedHouses.find((item) => item.id === houseId)
        if (!house) return
        setStreetViewMode(false)
        onSelectHouse(house)
        mapRef.current?.flyToPoint(house.lat, house.lon, 18.2)
      },
      toggleGps: toggleTracking,
      toggleStreetView: handleToggleStreetView,
      toggle3D: handleToggle3D,
      toggleAddHouse: () => {
        setStreetViewMode(false)
        setAddHouseMode((v) => !v)
      },
      saveOffline: onSaveOffline,
    })
  })

  const totalHouseCount = new Set([
    ...osmBuildings.map((b) => b.id),
    ...savedHouses.map((h) => h.id),
  ]).size

  return (
    <div
      className="map-modal"
      role="dialog"
      aria-modal="true"
      aria-label={isHindi ? 'बसुदेवा इंटरैक्टिव नक्शा' : 'Basudewa interactive map'}
    >
      <VillageSatelliteMap
        ref={mapRef}
        defaultView={defaultView}
        landmarks={landmarks}
        osmBuildings={osmBuildings}
        savedHouses={savedHouses}
        language={language}
        interactive
        showBuildings3D={showBuildings3D}
        showHouseLabels={showHouseLabels}
        addHouseMode={addHouseMode}
        userLocation={userLocation}
        activeRoute={activeRoute}
        activeLandmarkId={selectedLandmark?.id ?? null}
        activeHouseId={activeHouseId}
        onSelectLandmark={(lm) => {
          setAddHouseMode(false)
          onSelectLandmark(lm)
        }}
        onSelectHouse={(house) => {
          setAddHouseMode(false)
          onSelectLandmark(null)
          onSelectHouse(house)
        }}
        onAddHouseAt={(lat, lon) => {
          setAddHouseMode(false)
          onAddHouseAt(lat, lon)
        }}
      />

      <MapToolbar
        language={language}
        isOnline={isOnline}
        storageMode={storageMode}
        addHouseMode={addHouseMode}
        onClose={onClose}
      />

      <MapLayerControls
        language={language}
        showBuildings3D={showBuildings3D}
        showHouseLabels={showHouseLabels}
        addHouseMode={addHouseMode}
        streetViewMode={streetViewMode}
        navOpen={navOpen}
        offlineProgress={offlineProgress}
        houseCount={totalHouseCount}
        onToggleBuildings3D={() => setShowBuildings3D((v) => !v)}
        onToggleHouseLabels={() => setShowHouseLabels((v) => !v)}
        onToggleAddHouse={() => {
          setStreetViewMode(false)
          setNavOpen(false)
          setAddHouseMode((v) => !v)
        }}
        onToggleStreetView={() => {
          setNavOpen(false)
          handleToggleStreetView()
        }}
        onToggleNav={() => {
          setAddHouseMode(false)
          setStreetViewMode(false)
          onSelectLandmark(null)
          setNavOpen((v) => !v)
        }}
        onSaveOffline={onSaveOffline}
      />

      <MapZoomControls
        language={language}
        is3D={is3D}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onToggle3D={handleToggle3D}
        onResetView={() => {
          setIs3D(true)
          setStreetViewMode(false)
          mapRef.current?.resetView()
        }}
      />

      <MapLocationControl
        language={language}
        tracking={tracking}
        location={userLocation}
        error={gpsError}
        villageCenter={defaultView.center}
        onToggleTrack={toggleTracking}
        onRecenter={() => {
          if (userLocation) mapRef.current?.flyToPoint(userLocation.lat, userLocation.lon, 17.8)
        }}
      />

      {streetViewMode ? (
        <StreetViewControls
          language={language}
          photoCount={photoCount}
          onMoveForward={() => mapRef.current?.stepStreetView(22)}
          onMoveBackward={() => mapRef.current?.stepStreetView(-22)}
          onTurnLeft={() => mapRef.current?.rotateStreetView(-25)}
          onTurnRight={() => mapRef.current?.rotateStreetView(25)}
          onOpenGallery={onOpenPhotoGallery}
          onExit={() => {
            setStreetViewMode(false)
            mapRef.current?.exitStreetView()
          }}
        />
      ) : (
        <MapLandmarkBar
          landmarks={landmarks}
          activeLandmarkId={selectedLandmark?.id ?? null}
          language={language}
          onSelect={(lm) => {
            onSelectLandmark(lm)
            mapRef.current?.flyToPoint(lm.lat, lm.lon, 17.4)
          }}
        />
      )}

      {navOpen && (
        <NavigationPanel
          language={language}
          landmarks={landmarks}
          savedHouses={savedHouses}
          userLocation={userLocation}
          gpsLoading={loadingRoute && !activeRoute}
          origin={routeOrigin}
          destination={routeDestination}
          travelMode={travelMode}
          activeRoute={activeRoute}
          loadingRoute={loadingRoute}
          error={routeError}
          onSelectOrigin={handleSelectOrigin}
          onRequestGpsOrigin={handleRequestGpsOrigin}
          onSelectDestination={handleSelectDestination}
          onChangeMode={handleChangeTravelMode}
          onFitRoute={() => {
            if (activeRoute) mapRef.current?.fitRouteBounds(activeRoute.coordinates)
          }}
          onClearRoute={handleClearRoute}
          onClose={() => setNavOpen(false)}
        />
      )}

      {selectedLandmark && (
        <LandmarkStoryCard
          key={selectedLandmark.id}
          landmark={selectedLandmark}
          mediaRecord={landmarkMedia[selectedLandmark.id] ?? null}
          language={language}
          onClose={() => onSelectLandmark(null)}
          onOpenStreetView={handleOpenLandmarkStreetView}
          onNavigateTo={handleNavigateToLandmark}
          onViewPhoto={onViewLandmarkPhoto}
          onUploadPhoto={onUploadLandmarkPhoto}
          onRemovePhoto={onRemoveLandmarkPhoto}
        />
      )}
    </div>
  )
}
