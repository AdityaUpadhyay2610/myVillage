import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { LngLatBounds, Map as MapLibreMap, Marker, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'

// MapLibre GL v6 resolves its worker relative to import.meta.url, which breaks
// after Vite bundles into dist/assets/. Point it explicitly to the emitted worker URL.
setWorkerUrl(maplibreWorkerUrl)
import type {
  ActiveRoute,
  HouseRecord,
  Language,
  MapViewConfig,
  OsmBuildingNode,
  UserLocation,
  VillageLandmark,
} from '../../data'
import {
  buildBuildingsGeoJson,
  buildCirclePolygon,
  destinationPoint,
  type GeoJsonFeatureCollection,
} from '../../lib/geo'
import { createHouseLabelElement, createLandmarkPinElement } from '../../lib/mapMarkers'
import { createSatelliteStyle, MAP_SKY_SPEC } from '../../lib/mapStyle'

export interface SatelliteMapHandle {
  zoomIn: () => void
  zoomOut: () => void
  setTilt3D: (enable3D: boolean) => void
  resetView: () => void
  flyToPoint: (lat: number, lon: number, zoom?: number, pitch?: number) => void
  fitRouteBounds: (coordinates: Array<[number, number]>) => void
  enterStreetView: (lat?: number, lon?: number, bearing?: number) => void
  exitStreetView: () => void
  stepStreetView: (distanceMetres: number) => void
  rotateStreetView: (deltaDegrees: number) => void
}

interface VillageSatelliteMapProps {
  defaultView: MapViewConfig
  landmarks: VillageLandmark[]
  osmBuildings?: OsmBuildingNode[]
  savedHouses?: HouseRecord[]
  language: Language
  interactive: boolean
  showBuildings3D?: boolean
  showHouseLabels?: boolean
  addHouseMode?: boolean
  userLocation?: UserLocation | null
  activeRoute?: ActiveRoute | null
  activeLandmarkId?: string | null
  activeHouseId?: string | null
  onSelectLandmark?: (landmark: VillageLandmark) => void
  onSelectHouse?: (house: HouseRecord) => void
  onAddHouseAt?: (lat: number, lon: number) => void
  showStaticHint?: boolean
}

const BUILDINGS_SOURCE_ID = 'basudewa-buildings'
const BUILDINGS_LAYER_ID = 'basudewa-buildings-3d'
const USER_ACC_SOURCE_ID = 'basudewa-user-accuracy'
const USER_ACC_LAYER_ID = 'basudewa-user-accuracy-fill'
const ROUTE_SOURCE_ID = 'basudewa-route'
const ROUTE_CASING_LAYER_ID = 'basudewa-route-casing'
const ROUTE_LINE_LAYER_ID = 'basudewa-route-line'
const ROUTE_FALLBACK_LAYER_ID = 'basudewa-route-fallback'
const EMPTY_FC: GeoJsonFeatureCollection = { type: 'FeatureCollection', features: [] }

const VillageSatelliteMap = forwardRef<SatelliteMapHandle, VillageSatelliteMapProps>(
  function VillageSatelliteMap(
    {
      defaultView,
      landmarks,
      osmBuildings = [],
      savedHouses = [],
      language,
      interactive,
      showBuildings3D = true,
      showHouseLabels = true,
      addHouseMode = false,
      userLocation = null,
      activeRoute = null,
      activeLandmarkId = null,
      activeHouseId = null,
      onSelectLandmark,
      onSelectHouse,
      onAddHouseAt,
      showStaticHint = false,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<MapLibreMap | null>(null)
    const landmarkMarkersRef = useRef<Marker[]>([])
    const houseMarkersRef = useRef<Marker[]>([])
    const userMarkerRef = useRef<Marker | null>(null)
    const routeOriginMarkerRef = useRef<Marker | null>(null)
    const routeDestMarkerRef = useRef<Marker | null>(null)
    const styleReadyRef = useRef(false)
    const addModeRef = useRef(addHouseMode)
    const onAddHouseAtRef = useRef(onAddHouseAt)
    const isHindi = language === 'hi'

    useEffect(() => {
      addModeRef.current = addHouseMode
      onAddHouseAtRef.current = onAddHouseAt
      const canvas = mapRef.current?.getCanvas()
      if (canvas) {
        canvas.style.cursor = addHouseMode ? 'crosshair' : ''
      }
    }, [addHouseMode, onAddHouseAt])

    useImperativeHandle(ref, () => ({
      zoomIn: () => mapRef.current?.zoomIn({ duration: 280 }),
      zoomOut: () => mapRef.current?.zoomOut({ duration: 280 }),
      setTilt3D: (enable3D: boolean) => {
        mapRef.current?.easeTo({
          pitch: enable3D ? defaultView.pitch : 0,
          bearing: enable3D ? defaultView.bearing : 0,
          duration: 550,
        })
      },
      resetView: () => {
        mapRef.current?.flyTo({
          center: defaultView.center,
          zoom: defaultView.zoom,
          pitch: defaultView.pitch,
          bearing: defaultView.bearing,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
          duration: 750,
        })
      },
      flyToPoint: (lat: number, lon: number, zoom = 17.6, pitch = defaultView.pitch) => {
        mapRef.current?.flyTo({
          center: [lon, lat],
          zoom,
          pitch,
          duration: 800,
          essential: true,
        })
      },
      fitRouteBounds: (coordinates: Array<[number, number]>) => {
        const map = mapRef.current
        if (!map || coordinates.length < 2) return
        const bounds = new LngLatBounds(coordinates[0], coordinates[0])
        for (const coord of coordinates) {
          bounds.extend(coord)
        }
        const isDesktop = window.innerWidth > 760
        map.fitBounds(bounds, {
          padding: isDesktop
            ? { top: 130, right: 80, bottom: 90, left: 400 }
            : { top: 130, right: 40, bottom: 260, left: 40 },
          pitch: 0,
          bearing: 0,
          maxZoom: 16.5,
          duration: 1100,
        })
      },
      enterStreetView: (lat?: number, lon?: number, bearing?: number) => {
        const map = mapRef.current
        if (!map) return
        const center = map.getCenter()
        map.flyTo({
          center: [lon ?? center.lng, lat ?? center.lat],
          zoom: 18.6,
          pitch: 70,
          bearing: bearing ?? map.getBearing(),
          duration: 900,
          essential: true,
        })
      },
      exitStreetView: () => {
        mapRef.current?.easeTo({
          zoom: defaultView.zoom,
          pitch: defaultView.pitch,
          bearing: defaultView.bearing,
          duration: 650,
        })
      },
      stepStreetView: (distanceMetres: number) => {
        const map = mapRef.current
        if (!map) return
        const c = map.getCenter()
        const bearing = map.getBearing()
        const [nextLon, nextLat] = destinationPoint(c.lat, c.lng, distanceMetres, bearing)
        map.easeTo({ center: [nextLon, nextLat], duration: 480 })
      },
      rotateStreetView: (deltaDegrees: number) => {
        const map = mapRef.current
        if (!map) return
        map.easeTo({ bearing: map.getBearing() + deltaDegrees, duration: 350 })
      },
    }))

    // Initialize MapLibre map once per mode/defaultView change
    useEffect(() => {
      const container = containerRef.current
      if (!container) return

      const isDesktop = window.innerWidth > 900
      const initialPadding = interactive
        ? { top: 0, right: 0, bottom: 0, left: 0 }
        : isDesktop
          ? { top: 30, right: 20, bottom: 40, left: Math.round(Math.min(380, window.innerWidth * 0.28)) }
          : { top: 60, right: 16, bottom: 240, left: 16 }
      const initialZoom = interactive ? defaultView.zoom : Math.max(14.9, defaultView.zoom - 0.45)

      const map = new MapLibreMap({
        container,
        style: createSatelliteStyle(),
        center: defaultView.center,
        zoom: initialZoom,
        pitch: defaultView.pitch,
        bearing: defaultView.bearing,
        maxPitch: 75,
        // Allow zooming all the way out to view routes across India in interactive mode
        minZoom: interactive ? 3.5 : 12,
        maxZoom: 19.2,
        interactive,
        scrollZoom: interactive,
        dragPan: interactive,
        dragRotate: interactive,
        touchZoomRotate: interactive,
        doubleClickZoom: interactive,
        keyboard: interactive,
        attributionControl: interactive ? { compact: true } : false,
      })

      if (!interactive) {
        map.setPadding(initialPadding)
      }

      map.on('load', () => {
        try {
          map.setSky?.(MAP_SKY_SPEC)
        } catch {
          // Sky unavailable on current backend
        }

        if (!map.getSource(BUILDINGS_SOURCE_ID)) {
          map.addSource(BUILDINGS_SOURCE_ID, { type: 'geojson', data: EMPTY_FC })
          map.addLayer({
            id: BUILDINGS_LAYER_ID,
            type: 'fill-extrusion',
            source: BUILDINGS_SOURCE_ID,
            paint: {
              'fill-extrusion-color': [
                'match',
                ['get', 'placeType'],
                'school',
                '#60a5fa',
                'temple',
                '#f59e0b',
                [
                  'case',
                  ['get', 'named'],
                  '#e09555',
                  '#d7d0bf',
                ],
              ],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.72,
            },
          })
        }

        if (!map.getSource(USER_ACC_SOURCE_ID)) {
          map.addSource(USER_ACC_SOURCE_ID, { type: 'geojson', data: EMPTY_FC })
          map.addLayer({
            id: USER_ACC_LAYER_ID,
            type: 'fill',
            source: USER_ACC_SOURCE_ID,
            paint: {
              'fill-color': '#3b82f6',
              'fill-opacity': 0.16,
            },
          })
        }

        if (!map.getSource(ROUTE_SOURCE_ID)) {
          map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: EMPTY_FC })
          map.addLayer({
            id: ROUTE_CASING_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            filter: ['!=', ['get', 'fallback'], true],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': '#0b192c',
              'line-width': 10,
              'line-opacity': 0.85,
            },
          })
          map.addLayer({
            id: ROUTE_LINE_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            filter: ['!=', ['get', 'fallback'], true],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': '#3b82f6',
              'line-width': 5.5,
              'line-opacity': 1,
            },
          })
          map.addLayer({
            id: ROUTE_FALLBACK_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            filter: ['==', ['get', 'fallback'], true],
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
              'line-color': '#f59e0b',
              'line-width': 4.5,
              'line-dasharray': [2, 2],
              'line-opacity': 0.95,
            },
          })
        }

        styleReadyRef.current = true
      })

      if (interactive) {
        map.on('click', (event) => {
          if (!addModeRef.current || !onAddHouseAtRef.current) return
          onAddHouseAtRef.current(event.lngLat.lat, event.lngLat.lng)
        })
      }

      mapRef.current = map
      const resizeObserver = new ResizeObserver(() => map.resize())
      resizeObserver.observe(container)

      return () => {
        resizeObserver.disconnect()
        landmarkMarkersRef.current.forEach((m) => m.remove())
        landmarkMarkersRef.current = []
        houseMarkersRef.current.forEach((m) => m.remove())
        houseMarkersRef.current = []
        userMarkerRef.current?.remove()
        userMarkerRef.current = null
        routeOriginMarkerRef.current?.remove()
        routeOriginMarkerRef.current = null
        routeDestMarkerRef.current?.remove()
        routeDestMarkerRef.current = null
        styleReadyRef.current = false
        map.remove()
        mapRef.current = null
      }
    }, [defaultView, interactive])

    // Sync 3D building extrusions
    useEffect(() => {
      const map = mapRef.current
      if (!map) return
      const update = () => {
        const src = map.getSource(BUILDINGS_SOURCE_ID) as GeoJSONSource | undefined
        if (src) {
          src.setData(buildBuildingsGeoJson(osmBuildings, savedHouses))
        }
        if (map.getLayer(BUILDINGS_LAYER_ID)) {
          map.setLayoutProperty(
            BUILDINGS_LAYER_ID,
            'visibility',
            showBuildings3D ? 'visible' : 'none',
          )
        }
      }
      if (styleReadyRef.current || map.getSource(BUILDINGS_SOURCE_ID)) {
        update()
      } else {
        map.once('load', update)
        return () => {
          map.off('load', update)
        }
      }
    }, [osmBuildings, savedHouses, showBuildings3D])

    // Sync landmark markers (Schools, Temples, Villages)
    useEffect(() => {
      const map = mapRef.current
      if (!map) return

      landmarkMarkersRef.current.forEach((m) => m.remove())
      landmarkMarkersRef.current = landmarks.map((landmark) => {
        const el = createLandmarkPinElement(landmark, language, interactive, (item) => {
          map.flyTo({
            center: [item.lon, item.lat],
            zoom: Math.max(map.getZoom(), 17.2),
            duration: 750,
            essential: true,
          })
          onSelectLandmark?.(item)
        })
        if (activeLandmarkId === landmark.id) {
          el.classList.add('sat-pin-active')
        }
        return new Marker({ element: el, anchor: 'bottom' })
          .setLngLat([landmark.lon, landmark.lat])
          .addTo(map)
      })
    }, [landmarks, language, interactive, activeLandmarkId, onSelectLandmark])

    // Sync Family House & named house labels (interactive mode only)
    useEffect(() => {
      const map = mapRef.current
      if (!map) return
      houseMarkersRef.current.forEach((m) => m.remove())
      houseMarkersRef.current = []
      if (!interactive || !showHouseLabels) return

      const combined = new Map<string, HouseRecord>()
      for (const node of osmBuildings) {
        combined.set(node.id, {
          id: node.id,
          lat: node.lat,
          lon: node.lon,
          familyName: 'Family House',
          familyNameHi: 'परिवार का घर',
          source: 'osm',
          updatedAt: '',
          polygon: node.polygon,
        })
      }
      for (const saved of savedHouses) {
        combined.set(saved.id, saved)
      }

      houseMarkersRef.current = [...combined.values()].map((house) => {
        const isNamed = house.familyName !== 'Family House' || Boolean(house.familyNameHi && house.familyNameHi !== 'परिवार का घर')
        const label =
          language === 'hi'
            ? house.familyNameHi || (isNamed ? house.familyName : 'परिवार का घर')
            : house.familyName
        const el = createHouseLabelElement(label, {
          named: isNamed,
          hasPhoto: Boolean(house.imageUrl),
          active: activeHouseId === house.id,
          placeType: house.placeType ?? 'house',
          addedBy: house.addedBy,
          onClick: () => {
            map.flyTo({
              center: [house.lon, house.lat],
              zoom: Math.max(map.getZoom(), 18),
              duration: 600,
            })
            onSelectHouse?.(house)
          },
        })
        return new Marker({ element: el, anchor: 'center' })
          .setLngLat([house.lon, house.lat])
          .addTo(map)
      })
    }, [interactive, showHouseLabels, osmBuildings, savedHouses, language, activeHouseId, onSelectHouse])

    // Sync live GPS user marker + accuracy ring
    useEffect(() => {
      const map = mapRef.current
      if (!map) return
      const syncLocation = () => {
        const src = map.getSource(USER_ACC_SOURCE_ID) as GeoJSONSource | undefined
        if (!userLocation) {
          userMarkerRef.current?.remove()
          userMarkerRef.current = null
          src?.setData(EMPTY_FC)
          return
        }

        if (src) {
          src.setData({
            type: 'FeatureCollection',
            features: [buildCirclePolygon(userLocation.lat, userLocation.lon, Math.max(6, userLocation.accuracy))],
          })
        }

        if (!userMarkerRef.current) {
          const dot = document.createElement('div')
          dot.className = 'user-gps-dot'
          dot.innerHTML = '<span class="user-gps-pulse"></span><span class="user-gps-core"></span>'
          userMarkerRef.current = new Marker({ element: dot, anchor: 'center' })
            .setLngLat([userLocation.lon, userLocation.lat])
            .addTo(map)
        } else {
          userMarkerRef.current.setLngLat([userLocation.lon, userLocation.lat])
        }
      }

      if (styleReadyRef.current || map.getSource(USER_ACC_SOURCE_ID)) {
        syncLocation()
      } else {
        map.once('load', syncLocation)
        return () => {
          map.off('load', syncLocation)
        }
      }
    }, [userLocation])

    // Sync active route line & origin/destination markers (all-India navigation to Basudewa)
    useEffect(() => {
      const map = mapRef.current
      if (!map) return

      const syncMarkers = () => {
        if (!activeRoute || activeRoute.coordinates.length < 2) {
          routeOriginMarkerRef.current?.remove()
          routeOriginMarkerRef.current = null
          routeDestMarkerRef.current?.remove()
          routeDestMarkerRef.current = null
          return
        }

        if (!routeOriginMarkerRef.current) {
          const originPin = document.createElement('div')
          originPin.className = 'nav-origin-pin'
          originPin.textContent = 'A'
          originPin.title = activeRoute.origin.label
          routeOriginMarkerRef.current = new Marker({ element: originPin, anchor: 'center' })
            .setLngLat([activeRoute.origin.lon, activeRoute.origin.lat])
            .addTo(map)
        } else {
          routeOriginMarkerRef.current.getElement().title = activeRoute.origin.label
          routeOriginMarkerRef.current.setLngLat([activeRoute.origin.lon, activeRoute.origin.lat])
        }

        if (!routeDestMarkerRef.current) {
          const destPin = document.createElement('div')
          destPin.className = 'nav-dest-pin'
          destPin.textContent = 'B'
          destPin.title = activeRoute.destination.label
          routeDestMarkerRef.current = new Marker({ element: destPin, anchor: 'center' })
            .setLngLat([activeRoute.destination.lon, activeRoute.destination.lat])
            .addTo(map)
        } else {
          routeDestMarkerRef.current.getElement().title = activeRoute.destination.label
          routeDestMarkerRef.current.setLngLat([
            activeRoute.destination.lon,
            activeRoute.destination.lat,
          ])
        }
      }

      const syncRouteLayer = () => {
        const src = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined
        if (!src) return

        if (!activeRoute || activeRoute.coordinates.length < 2) {
          src.setData(EMPTY_FC)
          return
        }

        src.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { fallback: Boolean(activeRoute.isFallback) },
              geometry: {
                type: 'LineString',
                coordinates: activeRoute.coordinates,
              },
            },
          ],
        } as unknown as GeoJsonFeatureCollection)
      }

      // Markers update immediately regardless of tile/style loading state
      syncMarkers()

      // Route GeoJSON layer updates immediately once the source exists
      if (styleReadyRef.current || map.getSource(ROUTE_SOURCE_ID)) {
        syncRouteLayer()
      } else {
        map.once('load', syncRouteLayer)
        return () => {
          map.off('load', syncRouteLayer)
        }
      }
    }, [activeRoute])

    return (
      <div className={`sat-map-wrapper${interactive ? ' sat-map-interactive' : ' sat-map-static'}`}>
        <div ref={containerRef} className="sat-map-canvas" />
        <div className="sat-atmosphere-top" aria-hidden="true" />
        {!interactive && showStaticHint && (
          <div className="sat-static-badge" aria-hidden="true">
            <i />
            <span>
              {isHindi
                ? 'स्थिर उपग्रह दृश्य · नीचे स्क्रॉल करें'
                : 'STATIC SATELLITE VIEW · SCROLL DOWN'}
            </span>
          </div>
        )}
      </div>
    )
  },
)

export default VillageSatelliteMap
