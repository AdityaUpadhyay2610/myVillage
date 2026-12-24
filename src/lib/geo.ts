import type { HouseRecord, OsmBuildingNode, VillageData, VillageLandmark } from '../data'

export const ESRI_TILE_TEMPLATE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

export const BASUDEWA_BOUNDS = {
  south: 25.7175,
  north: 25.7275,
  west: 83.9815,
  east: 83.9955,
}

export function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function formatDistance(metres: number): string {
  if (metres < 1000) return `${Math.round(metres)} m`
  return `${(metres / 1000).toFixed(2)} km`
}

export function localMetresToLatLon(
  x: number,
  z: number,
  centre: { lat: number; lon: number },
): { lat: number; lon: number } {
  const latScale = 110540
  const lonScale = 111320 * Math.cos((centre.lat * Math.PI) / 180)
  return {
    lat: centre.lat - z / latScale,
    lon: centre.lon + x / lonScale,
  }
}

export function destinationPoint(
  lat: number,
  lon: number,
  distanceMetres: number,
  bearingDegrees: number,
): [number, number] {
  const R = 6371000
  const brng = (bearingDegrees * Math.PI) / 180
  const φ1 = (lat * Math.PI) / 180
  const λ1 = (lon * Math.PI) / 180
  const δ = distanceMetres / R
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(brng))
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    )
  return [(λ2 * 180) / Math.PI, (φ2 * 180) / Math.PI]
}

export function isExcludedLandmarkBuilding(
  lat: number,
  lon: number,
  tags: Record<string, string>,
  landmarks: VillageLandmark[],
): boolean {
  if (
    tags.amenity === 'school' ||
    tags.building === 'school' ||
    tags.amenity === 'place_of_worship' ||
    tags.building === 'temple' ||
    tags.building === 'mosque' ||
    tags.building === 'shrine'
  ) {
    return true
  }
  const excluded = landmarks.filter((item) => item.kind !== 'village')
  return excluded.some((landmark) => haversineMetres(lat, lon, landmark.lat, landmark.lon) < 28)
}

export function makeHouseFootprint(
  lat: number,
  lon: number,
  halfWidthMetres = 5.5,
  halfDepthMetres = 4.5,
): Array<[number, number]> {
  const latScale = 110540
  const lonScale = 111320 * Math.cos((lat * Math.PI) / 180)
  const dLat = halfDepthMetres / latScale
  const dLon = halfWidthMetres / lonScale
  return [
    [lon - dLon, lat - dLat],
    [lon + dLon, lat - dLat],
    [lon + dLon, lat + dLat],
    [lon - dLon, lat + dLat],
    [lon - dLon, lat - dLat],
  ]
}

export function extractOsmResidentialBuildings(
  village: VillageData | null,
  landmarks: VillageLandmark[],
): OsmBuildingNode[] {
  if (!village || !village.features.length) return []
  const result: OsmBuildingNode[] = []

  for (const feature of village.features) {
    if (feature.type !== 'buildings') continue
    const lat = feature.lat ?? (feature.z !== undefined ? localMetresToLatLon(feature.x ?? 0, feature.z, village.centre).lat : undefined)
    const lon = feature.lon ?? (feature.x !== undefined ? localMetresToLatLon(feature.x, feature.z ?? 0, village.centre).lon : undefined)
    if (lat === undefined || lon === undefined) continue
    if (isExcludedLandmarkBuilding(lat, lon, feature.tags, landmarks)) continue

    let ring: Array<[number, number]>
    if (feature.geometry && feature.geometry.length >= 3) {
      ring = feature.geometry.map((pt) => {
        const x = Array.isArray(pt) ? pt[0] : pt.x
        const z = Array.isArray(pt) ? pt[1] : pt.z
        const ll = localMetresToLatLon(x, z, village.centre)
        return [ll.lon, ll.lat] as [number, number]
      })
      const first = ring[0]
      const last = ring[ring.length - 1]
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([first[0], first[1]])
      }
    } else {
      ring = makeHouseFootprint(lat, lon)
    }

    const levels = Number(feature.tags['building:levels'])
    const height = Number.isFinite(levels) && levels > 0 ? Math.min(20, levels * 3.4) : 4.2 + (result.length % 3) * 1.4
    result.push({ id: feature.id, lat, lon, polygon: ring, height })
  }

  return result
}

export interface GeoJsonPolygonFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: {
    type: 'Polygon'
    coordinates: Array<Array<[number, number]>>
  }
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection'
  features: GeoJsonPolygonFeature[]
}

export function buildBuildingsGeoJson(
  osmBuildings: OsmBuildingNode[],
  savedHouses: HouseRecord[],
): GeoJsonFeatureCollection {
  const byId = new Map<string, GeoJsonPolygonFeature>()

  for (const node of osmBuildings) {
    const saved = savedHouses.find((h) => h.id === node.id)
    byId.set(node.id, {
      type: 'Feature',
      id: node.id,
      properties: {
        id: node.id,
        height: node.height,
        named: Boolean(saved),
        placeType: saved?.placeType ?? 'house',
        label: saved?.familyName ?? 'Family House',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [node.polygon],
      },
    })
  }

  for (const house of savedHouses) {
    if (byId.has(house.id)) continue
    byId.set(house.id, {
      type: 'Feature',
      id: house.id,
      properties: {
        id: house.id,
        height: house.placeType === 'school' ? 8 : house.placeType === 'temple' ? 7.5 : 5.5,
        named: true,
        placeType: house.placeType ?? 'house',
        label: house.familyName,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [house.polygon ?? makeHouseFootprint(house.lat, house.lon)],
      },
    })
  }

  return {
    type: 'FeatureCollection',
    features: [...byId.values()],
  }
}

export function buildCirclePolygon(
  lat: number,
  lon: number,
  radiusMetres: number,
  steps = 36,
): GeoJsonPolygonFeature {
  const coords: Array<[number, number]> = []
  for (let i = 0; i <= steps; i += 1) {
    coords.push(destinationPoint(lat, lon, radiusMetres, (i / steps) * 360))
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
  }
}

export function lonLatToTile(lon: number, lat: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom
  const x = Math.floor(((lon + 180) / 360) * n)
  const rad = (lat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
  return { x, y }
}

export function generateBasudewaTileUrls(minZoom = 14, maxZoom = 17): string[] {
  const urls: string[] = []
  for (let z = minZoom; z <= maxZoom; z += 1) {
    const nw = lonLatToTile(BASUDEWA_BOUNDS.west, BASUDEWA_BOUNDS.north, z)
    const se = lonLatToTile(BASUDEWA_BOUNDS.east, BASUDEWA_BOUNDS.south, z)
    for (let x = nw.x; x <= se.x; x += 1) {
      for (let y = nw.y; y <= se.y; y += 1) {
        urls.push(
          ESRI_TILE_TEMPLATE
            .replace('{z}', String(z))
            .replace('{y}', String(y))
            .replace('{x}', String(x)),
        )
      }
    }
  }
  return urls
}
