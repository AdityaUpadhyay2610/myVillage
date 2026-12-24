export type FeatureType = 'buildings' | 'roads' | 'water' | 'farmland' | 'trees' | 'places'

export interface MapFeature {
  id: string
  type: FeatureType
  categories?: FeatureType[]
  name?: string | null
  lat?: number
  lon?: number
  x?: number
  z?: number
  geometry?: Array<{ x: number; z: number } | [number, number]>
  tags: Record<string, string>
  source?: string
}

export interface VillageData {
  source: string
  status?: 'ready' | 'not-fetched'
  notice?: string
  fetchedAt: string | null
  centre: { lat: number; lon: number }
  radiusMetres: number
  coordinateSystem: string
  featureCounts: Record<FeatureType, number | null>
  features: MapFeature[]
}

export interface CustomSceneFeature {
  id: string
  sample?: boolean
  type: FeatureType
  x?: number
  z?: number
  width?: number
  depth?: number
  count?: number
  geometry?: Array<[number, number]>
  tags: Record<string, string>
}

export interface CustomStory {
  id: string
  sample?: boolean
  section: string
  name: { en: string; hi: string }
  x?: number
  z?: number
  photo: string
  story: { en: string; hi: string }
}

export type BuildingKind = 'school' | 'temple' | 'mosque' | 'worship' | 'house'

export interface CustomBuilding {
  id: string
  kind: BuildingKind
  x: number
  z: number
  width?: number
  depth?: number
  rotation?: number
  roof?: 'tile' | 'flat'
  courtyard?: boolean
  name?: { en: string; hi: string }
  sample?: boolean
  illustrative?: boolean
}

export interface IllustrativeCluster {
  id: string
  anchor: 'school' | 'temple'
  count: number
  minRadius: number
  maxRadius: number
  illustrative: true
}

export interface CustomData {
  notice: string
  sceneFeatures: CustomSceneFeature[]
  buildings: CustomBuilding[]
  illustrativeClusters: IllustrativeCluster[]
  items: CustomStory[]
}

export type DesignationTag =
  | 'developer'
  | 'pradhan'
  | 'teacher'
  | 'doctor'
  | 'elder'
  | 'farmer'
  | 'student'
  | 'member'

export interface PersonCardData {
  id: string
  placeholder: boolean
  isDefault?: boolean
  designationTag?: DesignationTag
  photo: string | null
  imagePath?: string | null
  imageSizeBytes?: number | null
  name: { en: string; hi: string }
  role: { en: string; hi: string }
  message: { en: string; hi: string }
  updatedAt?: string
}

export interface PeopleData {
  people: PersonCardData[]
}

export interface ContactData {
  village: { en: string; hi: string }
  address: { en: string; hi: string }
  email: { en: string; hi: string }
  phone: { en: string; hi: string }
  mapUrl: string
}

export interface TheatreProjectState {
  definitionVersion: string
  revisionHistory: string[]
  sheetsById: Record<string, unknown>
}

export type Language = 'en' | 'hi'

export type LandmarkKind = 'village' | 'school' | 'temple' | 'shrine'

export interface VillageLandmark {
  id: string
  kind: LandmarkKind
  lat: number
  lon: number
  name: { en: string; hi: string }
  labelAlign?: 'top' | 'left' | 'right'
  approximate?: boolean
  photo: string
  story: { en: string; hi: string }
}

export interface MapViewConfig {
  center: [number, number] // [lon, lat]
  zoom: number
  pitch: number
  bearing: number
}

export interface LandmarksData {
  notice: string
  defaultView: MapViewConfig
  landmarks: VillageLandmark[]
}

export type PlaceType = 'house' | 'temple' | 'school'

export interface HouseRecord {
  id: string
  lat: number
  lon: number
  familyName: string
  familyNameHi?: string | null
  note?: string | null
  imageUrl?: string | null
  imagePath?: string | null
  imageSizeBytes?: number | null
  is360?: boolean
  placeType?: PlaceType
  addedBy?: string | null
  source: 'osm' | 'community'
  updatedAt: string
  polygon?: Array<[number, number]> // [lon, lat] ring if from OSM
}

export interface OsmBuildingNode {
  id: string
  lat: number
  lon: number
  polygon: Array<[number, number]> // [lon, lat] closed ring
  height: number
}

export interface UserLocation {
  lat: number
  lon: number
  accuracy: number
  heading: number | null
  timestamp: number
}

export interface OfflineProgress {
  running: boolean
  done: number
  total: number
  cachedBytes: number
  error?: string | null
  completed?: boolean
}

export type NellaAction =
  | { type: 'fly_landmark'; landmarkId: string; label: string }
  | { type: 'fly_house'; houseId: string; label: string }
  | { type: 'locate_user'; label: string }
  | { type: 'toggle_street_view'; label: string }
  | { type: 'toggle_3d'; label: string }
  | { type: 'toggle_add_house'; label: string }
  | { type: 'save_offline'; label: string }
  | { type: 'open_map'; label: string }

export interface NellaSource {
  title: string
  url: string
  name: string
}

export interface NellaMessage {
  id: string
  role: 'nella' | 'user'
  text: string
  actions?: NellaAction[]
  source?: NellaSource
  timestamp: number
}

export interface StreetViewPhoto {
  id: string
  title: { en: string; hi: string }
  subtitle?: { en: string; hi: string }
  imageUrl: string
  lat: number
  lon: number
  is360?: boolean
}

export type TravelMode = 'driving' | 'bike' | 'foot'

export interface RoutePoint {
  lat: number
  lon: number
  label: string
}

export interface RouteStep {
  instruction: string
  distanceMetres: number
  durationSeconds: number
}

export interface ActiveRoute {
  origin: RoutePoint
  destination: RoutePoint
  mode: TravelMode
  coordinates: Array<[number, number]> // [lon, lat]
  distanceMetres: number
  durationSeconds: number
  steps: RouteStep[]
  isFallback?: boolean
}
