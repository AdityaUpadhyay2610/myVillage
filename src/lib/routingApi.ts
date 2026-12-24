import type { ActiveRoute, RoutePoint, RouteStep, TravelMode } from '../data'
import { haversineMetres } from './geo'
import { checkRateLimit, sanitizeText } from './security'

const OSRM_BASE = 'https://router.project-osrm.org/route/v1'
const PHOTON_BASE = 'https://photon.komoot.io/api/'

export const BASUDEWA_DESTINATION: RoutePoint = {
  lat: 25.722282,
  lon: 83.986977,
  label: 'Basudewa Village, Ballia',
}

export const INDIA_START_PRESETS: Array<RoutePoint & { hi: string }> = [
  { lat: 25.758, lon: 84.149, label: 'Ballia', hi: 'बलिया' },
  { lat: 25.744, lon: 83.963, label: 'Chitbara Gaon', hi: 'चितबड़ा गाँव' },
  { lat: 25.3176, lon: 82.9739, label: 'Varanasi', hi: 'वाराणसी' },
  { lat: 25.5941, lon: 85.1376, label: 'Patna', hi: 'पटना' },
  { lat: 26.8467, lon: 80.9462, label: 'Lucknow', hi: 'लखनऊ' },
  { lat: 28.6139, lon: 77.209, label: 'New Delhi', hi: 'नई दिल्ली' },
  { lat: 22.5726, lon: 88.3639, label: 'Kolkata', hi: 'कोलकाता' },
  { lat: 19.076, lon: 72.8777, label: 'Mumbai', hi: 'मुंबई' },
]

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    name?: string
    city?: string
    district?: string
    state?: string
    country?: string
    countrycode?: string
  }
}

export async function searchIndiaPlaces(rawQuery: string): Promise<RoutePoint[]> {
  const query = sanitizeText(rawQuery, 100)
  if (query.length < 2) return []
  if (typeof navigator !== 'undefined' && !navigator.onLine) return []

  const rl = checkRateLimit({ key: 'nav-search', maxAttempts: 20, windowMs: 60_000 })
  if (!rl.allowed) return []

  const url = `${PHOTON_BASE}?q=${encodeURIComponent(query)}&limit=6&lang=en&lat=25.72&lon=83.99`
  const resp = await fetch(url, { signal: AbortSignal.timeout(7000) })
  if (!resp.ok) return []

  const data = (await resp.json()) as { features?: PhotonFeature[] }
  const features = data.features ?? []

  // Prefer India results first
  const sorted = [...features].sort((a, b) => {
    const aIn = a.properties?.countrycode?.toUpperCase() === 'IN' ? 0 : 1
    const bIn = b.properties?.countrycode?.toUpperCase() === 'IN' ? 0 : 1
    return aIn - bIn
  })

  const results: RoutePoint[] = []
  for (const feature of sorted) {
    const coords = feature.geometry?.coordinates
    const props = feature.properties
    if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) continue
    const parts = [props?.name, props?.city || props?.district, props?.state, props?.country].filter(Boolean)
    const uniqueParts = [...new Set(parts)]
    const label = uniqueParts.join(', ') || `${coords[1].toFixed(4)}, ${coords[0].toFixed(4)}`
    results.push({ lon: coords[0], lat: coords[1], label })
  }

  return results
}

function osrmProfile(mode: TravelMode): 'driving' | 'foot' {
  // OSRM demo server serves full India road network reliably on driving/foot
  return mode === 'foot' ? 'foot' : 'driving'
}

function formatOsrmStep(step: {
  name?: string
  distance?: number
  duration?: number
  maneuver?: { type?: string; modifier?: string }
}): RouteStep {
  const type = step.maneuver?.type ?? 'continue'
  const modifier = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : ''
  const road = step.name?.trim() ? ` onto ${step.name.trim()}` : ''

  let instruction: string
  if (type === 'depart') instruction = `Start${road || ' along the road'}`
  else if (type === 'arrive') instruction = `Arrive at destination${road}`
  else if (type === 'roundabout' || type === 'rotary') instruction = `Take roundabout${modifier}${road}`
  else if (type === 'turn') instruction = `Turn${modifier}${road}`
  else if (type === 'merge') instruction = `Merge${modifier}${road}`
  else if (type === 'fork' || type === 'off ramp' || type === 'on ramp') {
    instruction = `Keep${modifier}${road}`
  } else {
    instruction = `Continue${modifier}${road}`
  }

  return {
    instruction,
    distanceMetres: Number(step.distance ?? 0),
    durationSeconds: Number(step.duration ?? 0),
  }
}

function buildFallbackRoute(
  origin: RoutePoint,
  destination: RoutePoint,
  mode: TravelMode,
): ActiveRoute {
  const straight = haversineMetres(origin.lat, origin.lon, destination.lat, destination.lon)
  const avgSpeedMs = mode === 'foot' ? 1.35 : mode === 'bike' ? 9.5 : 14.5
  return {
    origin,
    destination,
    mode,
    coordinates: [
      [origin.lon, origin.lat],
      [destination.lon, destination.lat],
    ],
    distanceMetres: straight,
    durationSeconds: straight / avgSpeedMs,
    steps: [
      {
        instruction: `Head directly toward ${destination.label} (offline estimate)`,
        distanceMetres: straight,
        durationSeconds: straight / avgSpeedMs,
      },
    ],
    isFallback: true,
  }
}

export async function fetchRouteToDestination(
  origin: RoutePoint,
  destination: RoutePoint,
  mode: TravelMode,
): Promise<ActiveRoute> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return buildFallbackRoute(origin, destination, mode)
  }

  const profile = osrmProfile(mode)
  const coordPair = `${origin.lon.toFixed(6)},${origin.lat.toFixed(6)};${destination.lon.toFixed(6)},${destination.lat.toFixed(6)}`
  const url = `${OSRM_BASE}/${profile}/${coordPair}?overview=full&geometries=geojson&steps=true`

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!resp.ok) return buildFallbackRoute(origin, destination, mode)

    const payload = (await resp.json()) as {
      code?: string
      routes?: Array<{
        distance: number
        duration: number
        geometry?: { coordinates?: Array<[number, number]> }
        legs?: Array<{
          steps?: Array<{
            name?: string
            distance?: number
            duration?: number
            maneuver?: { type?: string; modifier?: string }
          }>
        }>
      }>
    }

    const best = payload.routes?.[0]
    const coords = best?.geometry?.coordinates
    if (payload.code !== 'Ok' || !best || !coords || coords.length < 2) {
      return buildFallbackRoute(origin, destination, mode)
    }

    // Adjust estimated duration slightly for motorbike vs car on Indian highways
    const modeFactor = mode === 'bike' ? 1.18 : 1
    const rawSteps = best.legs?.flatMap((leg) => leg.steps ?? []) ?? []
    const steps = rawSteps.slice(0, 60).map(formatOsrmStep)

    return {
      origin,
      destination,
      mode,
      coordinates: coords,
      distanceMetres: best.distance,
      durationSeconds: best.duration * modeFactor,
      steps,
      isFallback: false,
    }
  } catch {
    return buildFallbackRoute(origin, destination, mode)
  }
}

export function formatRouteDistance(metres: number): string {
  if (metres < 1000) return `${Math.round(metres)} m`
  const km = metres / 1000
  return km >= 100 ? `${Math.round(km).toLocaleString('en-IN')} km` : `${km.toFixed(1)} km`
}

export function formatRouteDuration(seconds: number, isHindi: boolean): string {
  const totalMins = Math.max(1, Math.round(seconds / 60))
  const days = Math.floor(totalMins / 1440)
  const hours = Math.floor((totalMins % 1440) / 60)
  const mins = totalMins % 60

  if (isHindi) {
    if (days > 0) return `${days} दिन ${hours} घंटे`
    if (hours > 0) return mins > 0 ? `${hours} घंटे ${mins} मि` : `${hours} घंटे`
    return `${mins} मिनट`
  }

  if (days > 0) return `${days} d ${hours} hr`
  if (hours > 0) return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`
  return `${mins} min`
}

export function buildGoogleMapsDirectionsUrl(
  origin: RoutePoint | null,
  destination: RoutePoint,
  mode: TravelMode,
): string {
  const travelmode = mode === 'foot' ? 'walking' : mode === 'bike' ? 'two-wheeler' : 'driving'
  const base = `https://www.google.com/maps/dir/?api=1&destination=${destination.lat.toFixed(6)},${destination.lon.toFixed(6)}&travelmode=${travelmode}`
  if (!origin) return base
  return `${base}&origin=${origin.lat.toFixed(6)},${origin.lon.toFixed(6)}`
}
