import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const centre = { lat: 25.7214977, lon: 83.98780435 }
const radius = 800
const endpoint = process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const output = path.join(root, 'public', 'data', 'village.json')
const around = `(around:${radius},${centre.lat},${centre.lon})`
const query = `[out:json][timeout:120];
(
 nwr[building]${around}; nwr[highway]${around};
 nwr[natural=water]${around}; nwr[waterway]${around};
 nwr[landuse=farmland]${around}; nwr[landuse=orchard]${around}; nwr[landuse=vineyard]${around};
 nwr[natural=tree]${around}; nwr[natural=wood]${around}; nwr[landuse=forest]${around};
 nwr[amenity=school]${around}; nwr[amenity=place_of_worship]${around};
 nwr[name]${around};
);
out center geom;`

function localMetres(lat, lon) {
  const latScale = 110540
  const lonScale = 111320 * Math.cos((centre.lat * Math.PI) / 180)
  return { x: Number(((lon - centre.lon) * lonScale).toFixed(2)), z: Number(((centre.lat - lat) * latScale).toFixed(2)) }
}

function classify(tags) {
  if (tags.building) return 'buildings'
  if (tags.highway) return 'roads'
  if (tags.natural === 'water' || tags.waterway) return 'water'
  if (['farmland', 'orchard', 'vineyard'].includes(tags.landuse)) return 'farmland'
  if (tags.natural === 'tree' || tags.natural === 'wood' || tags.landuse === 'forest') return 'trees'
  if (tags.amenity === 'school' || tags.amenity === 'place_of_worship') return 'places'
  if (tags.name) return 'places'
  return null
}

function shape(element) {
  const tags = element.tags || {}
  const type = classify(tags)
  if (!type) return null
  const geometry = (element.geometry || []).filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lon)).map((point) => localMetres(point.lat, point.lon))
  let lat = element.lat ?? element.center?.lat
  let lon = element.lon ?? element.center?.lon
  if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && geometry.length) {
    lat = centre.lat - geometry.reduce((sum, point) => sum + point.z / 110540, 0) / geometry.length
    lon = centre.lon + geometry.reduce((sum, point) => sum + point.x, 0) / geometry.length / (111320 * Math.cos((centre.lat * Math.PI) / 180))
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const position = localMetres(lat, lon)
  if (Math.hypot(position.x, position.z) > radius + 1) return null
  return { id: `${element.type}/${element.id}`, type, categories: [...new Set([type, ...(tags.name ? ['places'] : [])])], name: tags.name || tags['name:en'] || tags['name:hi'] || null, lat, lon, ...position, geometry, tags, source: 'OpenStreetMap' }
}

async function main() {
  console.log(`Fetching OSM features within ${radius} m of ${centre.lat}, ${centre.lon}…`)
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'user-agent': 'basudewa-3d/1.0 (village community map project)',
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(150_000),
  })
  if (!response.ok) throw new Error(`Overpass returned ${response.status} ${response.statusText}`)
  const payload = await response.json()
  if (!Array.isArray(payload.elements)) throw new Error('Overpass response did not contain an elements array')
  const features = [...new Map(payload.elements.map(shape).filter(Boolean).map((feature) => [feature.id, feature])).values()]
  const featureCounts = Object.fromEntries(['buildings', 'roads', 'water', 'farmland', 'trees', 'places'].map((type) => [type, features.filter((feature) => (feature.categories || [feature.type]).includes(type)).length]))
  const data = {
    source: 'OpenStreetMap contributors', status: 'ready', fetchedAt: new Date().toISOString(), centre, radiusMetres: radius,
    coordinateSystem: 'Local metres: x east, z south; origin at centre. Longitude uses cos(latitude) scaling.', featureCounts, features,
  }
  await mkdir(path.dirname(output), { recursive: true })
  await writeFile(output, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  console.log(`Saved ${features.length} features to public/data/village.json`)
  for (const [type, count] of Object.entries(featureCounts)) console.log(`  ${type}: ${count}`)
}

main().catch((error) => { console.error(`OSM fetch failed: ${error.message}`); process.exitCode = 1 })
