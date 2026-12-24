import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Html, Sky } from '@react-three/drei'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { BuildingKind, CustomBuilding, CustomSceneFeature, IllustrativeCluster, Language, MapFeature } from '../data'

type Feature = MapFeature | CustomSceneFeature
type Building = {
  id: string
  kind: BuildingKind
  x: number
  z: number
  width: number
  depth: number
  height: number
  rotation: number
  points: Array<[number, number]>
  roof: 'tile' | 'flat'
  sample: boolean
  illustrative: boolean
  courtyard: boolean
  name?: { en: string; hi: string }
}

const homePalette = ['#e5d0ae', '#e9d8ba', '#d7c09d', '#eddfc8', '#d9c7aa', '#e6cfad']

function featurePoints(feature: Pick<MapFeature, 'geometry'> | Pick<CustomSceneFeature, 'geometry'>): Array<[number, number]> {
  return (feature.geometry ?? []).map((point) => Array.isArray(point) ? point : [point.x, point.z])
}

function kindFor(tags: Record<string, string>): BuildingKind {
  if (tags.amenity === 'school' || tags.building === 'school') return 'school'
  if (tags.building === 'mosque' || tags.religion === 'muslim' || tags.religion === 'islam') return 'mosque'
  if (tags.building === 'temple' || (tags.amenity === 'place_of_worship' && tags.religion === 'hindu')) return 'temple'
  if (tags.amenity === 'place_of_worship') return 'worship'
  return 'house'
}

function fromMap(feature: MapFeature): Building | null {
  const isBuilding = feature.type === 'buildings'
  const isLandmark = feature.tags.amenity === 'school' || feature.tags.amenity === 'place_of_worship' || feature.tags.building === 'school' || feature.tags.building === 'temple' || feature.tags.building === 'mosque'
  if (!isBuilding && !isLandmark) return null
  const kind = kindFor(feature.tags)
  const points = featurePoints(feature)
  const minX = points.length ? Math.min(...points.map(([x]) => x)) : (feature.x ?? 0) - (kind === 'school' ? 26 : 7)
  const maxX = points.length ? Math.max(...points.map(([x]) => x)) : (feature.x ?? 0) + (kind === 'school' ? 26 : 7)
  const minZ = points.length ? Math.min(...points.map(([, z]) => z)) : (feature.z ?? 0) - 7
  const maxZ = points.length ? Math.max(...points.map(([, z]) => z)) : (feature.z ?? 0) + 7
  const x = feature.x ?? (minX + maxX) / 2
  const z = feature.z ?? (minZ + maxZ) / 2
  const width = Math.max(kind === 'school' ? 24 : 6, maxX - minX)
  const depth = Math.max(6, maxZ - minZ)
  const widthCapped = Math.min(width, kind === 'school' ? 72 : 32)
  const depthCapped = Math.min(depth, kind === 'school' ? 48 : 32)
  const roof: Building['roof'] = feature.tags['roof:shape'] === 'flat' ? 'flat' : hash(feature.id) % 4 === 0 ? 'flat' : 'tile'
  return {
    id: feature.id, kind, x, z, width: widthCapped, depth: depthCapped,
    height: kind === 'school' ? 7 : 4.2, rotation: 0, points, roof,
    sample: false, illustrative: false, courtyard: false,
    name: feature.name ? { en: feature.name, hi: feature.tags['name:hi'] ?? feature.name } : undefined,
  }
}

function fromCustom(building: CustomBuilding): Building {
  const width = building.width ?? (building.kind === 'school' ? 46 : building.kind === 'temple' ? 20 : 10)
  const depth = building.depth ?? (building.kind === 'school' ? 28 : 10)
  return {
    id: building.id, kind: building.kind, x: building.x, z: building.z,
    width, depth, height: building.kind === 'school' ? 7 : building.kind === 'temple' ? 8 : 4.2,
    rotation: (building.rotation ?? 0) * Math.PI / 180, points: [],
    roof: building.roof ?? (building.kind === 'house' ? 'tile' : 'flat'),
    sample: Boolean(building.sample), illustrative: Boolean(building.illustrative),
    courtyard: building.courtyard ?? building.kind === 'house', name: building.name,
  }
}

function hash(value: string) {
  let result = 0
  for (let index = 0; index < value.length; index += 1) result = (result * 31 + value.charCodeAt(index)) | 0
  return Math.abs(result)
}

function distanceToSegment(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const divisor = dx * dx + dz * dz || 1
  const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / divisor, 0, 1)
  return Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz))
}

function insidePolygon(x: number, z: number, points: Array<[number, number]>) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, zi] = points[i]
    const [xj, zj] = points[j]
    if (((zi > z) !== (zj > z)) && x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-8) + xi) inside = !inside
  }
  return inside
}

function createClusterHomes(anchors: Building[], existing: Building[], clusters: IllustrativeCluster[], features: Feature[]) {
  const homes: Building[] = []
  const labels: Array<{ id: string; x: number; z: number; count: number }> = []
  for (const cluster of clusters) {
    const anchor = anchors.find((item) => item.kind === cluster.anchor)
    if (!anchor) continue
    const outerRadius = Math.max(cluster.minRadius, cluster.maxRadius)
    const nearby = [...existing, ...homes].some((house) => house.kind === 'house' && Math.hypot(house.x - anchor.x, house.z - anchor.z) < outerRadius)
    if (nearby) continue
    const roads = features.filter((feature) => feature.type === 'roads' && feature.geometry && feature.geometry.length > 1).map(featurePoints)
    const waters = features.filter((feature) => feature.type === 'water').map((feature) => ({ feature, points: featurePoints(feature) }))
    const desired = THREE.MathUtils.clamp(Math.round(cluster.count), 8, 15)
    let placed = 0
    for (let index = 0; index < 420 && placed < desired; index += 1) {
      const angle = index * 2.399963
      const radiusT = ((index * 7) % 29) / 28
      const radius = cluster.minRadius + (cluster.maxRadius - cluster.minRadius) * radiusT
      const x = anchor.x + Math.cos(angle) * radius
      const z = anchor.z + Math.sin(angle) * radius
      if (Math.hypot(x, z) > 790) continue
      if (roads.some((line) => line.some((point, pointIndex) => pointIndex > 0 && distanceToSegment(x, z, line[pointIndex - 1], point) < 13))) continue
      const tooCloseToWater = waters.some(({ feature, points }) => {
        if (points.length > 2 && insidePolygon(x, z, points)) return true
        if (points.length > 1 && feature.tags.waterway) return points.some((point, pointIndex) => pointIndex > 0 && distanceToSegment(x, z, points[pointIndex - 1], point) < 14)
        return feature.x !== undefined && feature.z !== undefined && Math.hypot(x - feature.x, z - feature.z) < 18
      })
      if (tooCloseToWater) continue
      if ([...existing, ...homes].some((item) => Math.hypot(x - item.x, z - item.z) < Math.max(item.width, item.depth) * 0.7 + 12)) continue
      const houseIndex = placed
      homes.push({
        id: `${cluster.id}-${houseIndex + 1}`, kind: 'house', x, z,
        width: 8 + (houseIndex % 3), depth: 6 + (houseIndex % 2), height: 4,
        rotation: angle + Math.PI / 2, points: [], roof: houseIndex % 4 === 0 ? 'flat' : 'tile',
        sample: true, illustrative: true, courtyard: true,
      })
      placed += 1
    }
    if (placed) labels.push({ id: cluster.id, x: anchor.x, z: anchor.z, count: placed })
  }
  return { homes, labels }
}

function localFootprint(building: Building) {
  if (building.points.length >= 3) return building.points.map(([x, z]) => [x - building.x, z - building.z] as [number, number])
  const halfW = building.width / 2
  const halfD = building.depth / 2
  return [[-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD]] as Array<[number, number]>
}

function extrudedFootprint(building: Building, height: number) {
  const shape = new THREE.Shape()
  const points = localFootprint(building)
  const angle = building.points.length >= 3 ? 0 : building.rotation
  const transformed = points.map(([x, z]) => [x * Math.cos(angle) - z * Math.sin(angle), x * Math.sin(angle) + z * Math.cos(angle)] as [number, number])
  shape.moveTo(transformed[0][0], -transformed[0][1])
  transformed.slice(1).forEach(([x, z]) => shape.lineTo(x, -z))
  shape.closePath()
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1, steps: 1 })
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  return geometry
}

function HouseBodyBatch({ houses }: { houses: Building[] }) {
  const geometry = useMemo(() => {
    const geometries = houses.map((house) => {
      const body = extrudedFootprint(house, house.height)
      const color = new THREE.Color(house.illustrative ? '#dbc08e' : homePalette[hash(house.id) % homePalette.length])
      const colorAttribute = new Float32Array(body.attributes.position.count * 3)
      for (let vertex = 0; vertex < body.attributes.position.count; vertex += 1) color.toArray(colorAttribute, vertex * 3)
      body.setAttribute('color', new THREE.BufferAttribute(colorAttribute, 3))
      body.translate(house.x, 0, house.z)
      return body
    })
    const merged = mergeGeometries(geometries, false) ?? new THREE.BufferGeometry()
    geometries.forEach((item) => item.dispose())
    return merged
  }, [houses])
  return <mesh geometry={geometry}>
    <meshStandardMaterial vertexColors roughness={0.95} flatShading />
  </mesh>
}

function gabledRoofGeometry() {
  const positions = new Float32Array([
    -0.5, 0, -0.5, 0, 1, -0.5, 0.5, 0, -0.5,
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5,
    -0.5, 0, -0.5, -0.5, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
    0.5, 0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0.5, 0, 0.5,
  ])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8, 6, 8, 9, 10, 11, 12, 10, 12, 13])
  geometry.computeVertexNormals()
  return geometry
}

function HouseRoofs({ houses, style }: { houses: Building[]; style: 'tile' | 'flat' }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => style === 'tile' ? gabledRoofGeometry() : new THREE.BoxGeometry(1, 0.32, 1), [style])
  const selected = useMemo(() => houses.filter((house) => house.roof === style), [houses, style])
  const matrices = useMemo(() => selected.map((house) => {
    const y = style === 'tile' ? house.height : house.height + 0.16
    const scaleY = style === 'tile' ? Math.min(3.4, house.depth * 0.42) : 1
    return new THREE.Matrix4().compose(new THREE.Vector3(house.x, y, house.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation), new THREE.Vector3(house.width + 0.9, scaleY, house.depth + 0.8))
  }), [selected, style])
  useLayoutEffect(() => {
    if (!mesh.current) return
    matrices.forEach((matrix, index) => {
      mesh.current!.setMatrixAt(index, matrix)
      const house = selected[index]
      const roofColor = house.illustrative ? '#ad7355' : house.roof === 'flat' ? '#d0bea0' : ['#ad7255', '#bd8060', '#93644e'][hash(house.id) % 3]
      mesh.current!.setColorAt(index, new THREE.Color(roofColor))
    })
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [matrices, selected])
  return <instancedMesh ref={mesh} args={[geometry, undefined, selected.length]}>
    <meshStandardMaterial flatShading roughness={1} />
  </instancedMesh>
}

function CourtyardBatch({ houses }: { houses: Building[] }) {
  const groundMesh = useRef<THREE.InstancedMesh>(null)
  const fenceMesh = useRef<THREE.InstancedMesh>(null)
  const groundGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const fenceGeometry = useMemo(() => new THREE.BoxGeometry(1, 0.85, 1), [])
  const grounds = useMemo(() => houses.map((house) => new THREE.Matrix4().compose(new THREE.Vector3(house.x, 0.025, house.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), new THREE.Vector3(house.width + 13, house.depth + 12, 1))), [houses])
  const fences = useMemo(() => houses.flatMap((house) => {
    const w = house.width + 13
    const d = house.depth + 12
    return [
      new THREE.Matrix4().compose(new THREE.Vector3(house.x, 0.52, house.z - d / 2), new THREE.Quaternion(), new THREE.Vector3(w, 1, 0.8)),
      new THREE.Matrix4().compose(new THREE.Vector3(house.x, 0.52, house.z + d / 2), new THREE.Quaternion(), new THREE.Vector3(w * 0.42, 1, 0.8)),
      new THREE.Matrix4().compose(new THREE.Vector3(house.x - w / 2, 0.52, house.z), new THREE.Quaternion(), new THREE.Vector3(0.8, 1, d)),
      new THREE.Matrix4().compose(new THREE.Vector3(house.x + w / 2, 0.52, house.z), new THREE.Quaternion(), new THREE.Vector3(0.8, 1, d)),
    ]
  }), [houses])
  useLayoutEffect(() => {
    if (groundMesh.current) {
      grounds.forEach((matrix, index) => { groundMesh.current!.setMatrixAt(index, matrix); groundMesh.current!.setColorAt(index, new THREE.Color(index % 2 ? '#c2b98e' : '#cbc39b')) })
      groundMesh.current.instanceMatrix.needsUpdate = true
      if (groundMesh.current.instanceColor) groundMesh.current.instanceColor.needsUpdate = true
    }
    if (fenceMesh.current) {
      fences.forEach((matrix, index) => fenceMesh.current!.setMatrixAt(index, matrix))
      fenceMesh.current.instanceMatrix.needsUpdate = true
    }
  }, [grounds, fences])
  return <>
    <instancedMesh ref={groundMesh} args={[groundGeometry, undefined, houses.length]}>
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
    <instancedMesh ref={fenceMesh} args={[fenceGeometry, undefined, fences.length]}>
      <meshStandardMaterial color="#d4c29f" roughness={1} />
    </instancedMesh>
  </>
}

function HouseVillage({ houses }: { houses: Building[] }) {
  const courtyards = houses.filter((house) => house.courtyard)
  return <>
    <HouseBodyBatch houses={houses} />
    <HouseRoofs houses={houses} style="tile" />
    <HouseRoofs houses={houses} style="flat" />
    {courtyards.length > 0 && <CourtyardBatch houses={courtyards} />}
  </>
}

function SchoolBuilding({ building, language }: { building: Building; language: Language }) {
  const body = useMemo(() => extrudedFootprint({ ...building, rotation: 0 }, building.height), [building])
  const width = building.width
  const depth = building.depth
  const sideLength = width * 0.67
  const frontZ = depth / 2
  const pillars = Array.from({ length: 6 }, (_, index) => (index - 2.5) * (width * 0.14))
  return <group position={[building.x, 0, building.z]} rotation-y={building.rotation}>
    <mesh geometry={body}><meshStandardMaterial color="#e7d2af" flatShading roughness={1} /></mesh>
    <mesh position={[0, building.height + 0.35, 0]}><boxGeometry args={[width + 1.4, 0.7, depth + 1.2]} /><meshStandardMaterial color="#bd9d78" flatShading /></mesh>
    <mesh position={[0, 0.12, frontZ + 8]}><boxGeometry args={[width + 22, 0.22, 15]} /><meshStandardMaterial color="#c8b58d" roughness={1} /></mesh>
    {pillars.map((x) => <mesh key={`pillar-${x}`} position={[x, building.height * 0.5, frontZ + 4.6]}><boxGeometry args={[0.85, building.height, 0.85]} /><meshStandardMaterial color="#f1e5cd" flatShading /></mesh>)}
    {[-0.3, 0, 0.3].map((offset) => <mesh key={offset} position={[offset * width, 1.45, frontZ + 0.15]}><boxGeometry args={[width * 0.075, 2.9, 0.15]} /><meshStandardMaterial color="#8f7052" /></mesh>)}
    <mesh position={[0, 0.9, -depth / 2 - 5]}><boxGeometry args={[width + 18, 1.5, 1.1]} /><meshStandardMaterial color="#ccb991" flatShading /></mesh>
    <mesh position={[-sideLength / 2 - 5, 0.9, frontZ + 9]}><boxGeometry args={[1.1, 1.5, 15]} /><meshStandardMaterial color="#ccb991" flatShading /></mesh>
    <mesh position={[sideLength / 2 + 5, 0.9, frontZ + 9]}><boxGeometry args={[1.1, 1.5, 15]} /><meshStandardMaterial color="#ccb991" flatShading /></mesh>
    <mesh position={[-sideLength / 2 - 5, 0.9, frontZ + 17]}><boxGeometry args={[1.1, 1.5, 1]} /><meshStandardMaterial color="#ccb991" flatShading /></mesh>
    <mesh position={[sideLength / 2 + 5, 0.9, frontZ + 17]}><boxGeometry args={[1.1, 1.5, 1]} /><meshStandardMaterial color="#ccb991" flatShading /></mesh>
    <mesh position={[-sideLength / 2 - 5.4, 4.3, frontZ + 18]}><cylinderGeometry args={[0.22, 0.3, 7, 5]} /><meshStandardMaterial color="#725a40" /></mesh>
    <mesh position={[-sideLength / 2 + 1, 5.7, frontZ + 18]} rotation-y={Math.PI / 2}><planeGeometry args={[5.5, 3.1]} /><meshStandardMaterial color="#df9a53" side={THREE.DoubleSide} /></mesh>
    <Html position={[0, 5.7, frontZ + 18]} center distanceFactor={125}>
      <span className="school-sign">{language === 'hi' ? building.name?.hi ?? building.name?.en ?? 'विद्यालय · नमूना संकेत' : building.name?.en ?? 'SCHOOL · ILLUSTRATIVE SIGN'}</span>
    </Html>
  </group>
}

function SaffronFlag({ position }: { position: [number, number, number] }) {
  return <group position={position}>
    <mesh position-y={4.5}><cylinderGeometry args={[0.15, 0.2, 9, 5]} /><meshStandardMaterial color="#866d4d" /></mesh>
    <mesh position={[2.2, 7.1, 0]}><boxGeometry args={[4.4, 2.2, 0.12]} /><meshStandardMaterial color="#e88940" flatShading /></mesh>
  </group>
}

function TempleBuilding({ building }: { building: Building }) {
  const body = useMemo(() => extrudedFootprint({ ...building, rotation: 0 }, building.height), [building])
  const width = building.width
  const depth = building.depth
  const top = building.height + 3.8
  return <group position={[building.x, 0, building.z]} rotation-y={building.rotation}>
    <mesh position-y={0.9}><boxGeometry args={[width + 8, 1.8, depth + 8]} /><meshStandardMaterial color="#d6b88e" flatShading /></mesh>
    <mesh geometry={body} position-y={1.8}><meshStandardMaterial color="#d5a979" flatShading roughness={1} /></mesh>
    {[0, 1, 2, 3].map((step) => <mesh key={step} position={[0, 0.18 + step * 0.28, depth / 2 + 5 + step * 0.9]}><boxGeometry args={[width * 0.56 + step * 4, 0.35, 2.4]} /><meshStandardMaterial color="#c9a57b" flatShading /></mesh>)}
    <mesh position={[0, top, 0]}><coneGeometry args={[width * 0.3, 6.5, 6]} /><meshStandardMaterial color="#bd7c50" flatShading /></mesh>
    <mesh position={[0, top + 4.8, 0]}><coneGeometry args={[width * 0.19, 4.5, 6]} /><meshStandardMaterial color="#d08a55" flatShading /></mesh>
    <mesh position={[0, top + 8.1, 0]}><sphereGeometry args={[0.85, 6, 5]} /><meshStandardMaterial color="#c89043" metalness={0.35} roughness={0.4} /></mesh>
    <mesh position={[0, top + 9.35, 0]}><coneGeometry args={[0.45, 1.7, 5]} /><meshStandardMaterial color="#c89043" metalness={0.25} roughness={0.45} /></mesh>
    <SaffronFlag position={[width * 0.43, 0, -depth * 0.35]} />
    <mesh position={[width * 0.36, 4.2, depth * 0.57]}><cylinderGeometry args={[0.75, 1.05, 1.1, 8]} /><meshStandardMaterial color="#bd934f" metalness={0.55} roughness={0.38} /></mesh>
    <mesh position={[0, 1.8 + building.height * 0.45, depth / 2 + 0.12]}><boxGeometry args={[width * 0.16, building.height * 0.65, 0.18]} /><meshStandardMaterial color="#76543e" /></mesh>
  </group>
}

function MosqueBuilding({ building }: { building: Building }) {
  const width = building.width
  const depth = building.depth
  return <group position={[building.x, 0, building.z]} rotation-y={building.rotation}>
    <mesh position-y={0.5}><boxGeometry args={[width + 4, 1, depth + 4]} /><meshStandardMaterial color="#d1c8aa" flatShading /></mesh>
    <mesh position-y={3.4}><boxGeometry args={[width, 5.8, depth]} /><meshStandardMaterial color="#e6d8ba" flatShading /></mesh>
    <mesh position={[0, 6.8, 0]} scale={[width * 0.34, 3.1, depth * 0.34]}><sphereGeometry args={[1, 7, 5]} /><meshStandardMaterial color="#a9b6a0" flatShading /></mesh>
    {[-1, 1].map((side) => <group key={side} position={[side * (width / 2 + 3), 0, -depth / 2]}>
      <mesh position-y={5}><cylinderGeometry args={[0.8, 1.1, 10, 5]} /><meshStandardMaterial color="#d8c9a8" flatShading /></mesh>
      <mesh position-y={10.7}><coneGeometry args={[1.15, 2.2, 5]} /><meshStandardMaterial color="#aa8d64" flatShading /></mesh>
    </group>)}
    <mesh position={[0, 2.2, depth / 2 + 0.12]}><boxGeometry args={[2.8, 4.4, 0.15]} /><meshStandardMaterial color="#7c614a" /></mesh>
  </group>
}

function GenericWorshipBuilding({ building }: { building: Building }) {
  const body = useMemo(() => extrudedFootprint({ ...building, rotation: 0 }, building.height), [building])
  return <group position={[building.x, 0, building.z]} rotation-y={building.rotation}>
    <mesh geometry={body}><meshStandardMaterial color="#e2d5b5" flatShading /></mesh>
    <mesh position-y={building.height + 0.45}><boxGeometry args={[building.width + 1, 0.8, building.depth + 1]} /><meshStandardMaterial color="#a98c68" flatShading /></mesh>
    <mesh position={[0, 2.2, building.depth / 2 + 0.1]}><boxGeometry args={[2.5, 4.4, 0.15]} /><meshStandardMaterial color="#81684f" /></mesh>
  </group>
}

function LandmarkBuildings({ buildings, language }: { buildings: Building[]; language: Language }) {
  return <>
    {buildings.map((building) => building.kind === 'school'
      ? <SchoolBuilding key={building.id} building={building} language={language} />
      : building.kind === 'temple'
        ? <TempleBuilding key={building.id} building={building} />
        : building.kind === 'mosque'
          ? <MosqueBuilding key={building.id} building={building} />
          : <GenericWorshipBuilding key={building.id} building={building} />)}
  </>
}

function FieldPatches({ features }: { features: Feature[] }) {
  const fields = features.filter((feature) => feature.type === 'farmland' && (feature.geometry?.length ?? 0) >= 3)
  return <>{fields.map((field, index) => <PolygonPatch key={field.id} points={featurePoints(field)} y={-0.2 + index * 0.002} color={index % 2 ? '#b9c782' : '#c5d18f'} />)}</>
}

function WaterPatches({ features }: { features: Feature[] }) {
  const waters = features.filter((feature) => feature.type === 'water' && (feature.geometry?.length ?? 0) >= 3 && !feature.tags.waterway)
  return <>{waters.map((water) => <PolygonPatch key={water.id} points={featurePoints(water)} y={0.1} color="#77bfc4" />)}</>
}

function WoodlandPatches({ features }: { features: Feature[] }) {
  const woodlands = features.filter((feature) => feature.type === 'trees' && (feature.tags.natural === 'wood' || feature.tags.landuse === 'forest') && (feature.geometry?.length ?? 0) >= 3)
  return <>{woodlands.map((woodland) => <PolygonPatch key={woodland.id} points={featurePoints(woodland)} y={-0.05} color="#91aa7b" />)}</>
}

function PolygonPatch({ points, y, color }: { points: Array<[number, number]>; y: number; color: string }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(points[0][0], -points[0][1])
    points.slice(1).forEach(([x, z]) => shape.lineTo(x, -z))
    shape.closePath()
    const result = new THREE.ShapeGeometry(shape)
    result.rotateX(-Math.PI / 2)
    result.translate(0, y, 0)
    return result
  }, [points, y])
  return <mesh geometry={geometry}><meshStandardMaterial color={color} roughness={color === '#77bfc4' ? 0.28 : 1} metalness={color === '#77bfc4' ? 0.05 : 0} /></mesh>
}

function LinearFeatures({ features, type }: { features: Feature[]; type: 'roads' | 'water' }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const segments = useMemo(() => features.filter((feature) => feature.type === type && (feature.geometry?.length ?? 0) > 1 && (type === 'water' ? Boolean(feature.tags.waterway) : true)).flatMap((feature) => {
    const points = featurePoints(feature)
    const width = type === 'water' ? 4.5 : feature.tags.highway === 'primary' ? 12 : feature.tags.highway === 'secondary' ? 8 : feature.tags.highway === 'tertiary' ? 6 : 4.5
    return points.slice(1).map(([x2, z2], index) => {
      const [x1, z1] = points[index]
      const length = Math.hypot(x2 - x1, z2 - z1)
      const angle = Math.atan2(z2 - z1, x2 - x1)
      return new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, type === 'water' ? 0.15 : 0.05, (z1 + z2) / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle), new THREE.Vector3(length, 0.2, width))
    })
  }), [features, type])
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  useLayoutEffect(() => {
    if (!mesh.current) return
    segments.forEach((matrix, index) => mesh.current!.setMatrixAt(index, matrix))
    mesh.current.instanceMatrix.needsUpdate = true
  }, [segments])
  return <instancedMesh ref={mesh} args={[geometry, undefined, segments.length]}><meshStandardMaterial color={type === 'water' ? '#77bfc4' : '#aa9b83'} roughness={type === 'water' ? 0.3 : 1} /></instancedMesh>
}

function TreeBatch({ positions }: { positions: Array<[number, number]> }) {
  const crownMesh = useRef<THREE.InstancedMesh>(null)
  const trunkMesh = useRef<THREE.InstancedMesh>(null)
  const crownGeometry = useMemo(() => new THREE.ConeGeometry(4.8, 12, 5), [])
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.8, 1.2, 4, 5), [])
  const crownMatrices = useMemo(() => positions.map(([x, z], index) => new THREE.Matrix4().compose(new THREE.Vector3(x, 8 + (index % 3) * 0.3, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), index * 0.71), new THREE.Vector3(1, 0.82 + (index % 3) * 0.08, 1))), [positions])
  const trunkMatrices = useMemo(() => positions.map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 2, z)), [positions])
  useLayoutEffect(() => {
    if (crownMesh.current) {
      crownMatrices.forEach((matrix, index) => crownMesh.current!.setMatrixAt(index, matrix))
      crownMesh.current.instanceMatrix.needsUpdate = true
    }
    if (trunkMesh.current) {
      trunkMatrices.forEach((matrix, index) => trunkMesh.current!.setMatrixAt(index, matrix))
      trunkMesh.current.instanceMatrix.needsUpdate = true
    }
  }, [crownMatrices, trunkMatrices])
  return <group>
    <instancedMesh ref={crownMesh} args={[crownGeometry, undefined, positions.length]}><meshStandardMaterial color="#668b5b" flatShading roughness={1} /></instancedMesh>
    <instancedMesh ref={trunkMesh} args={[trunkGeometry, undefined, positions.length]}><meshStandardMaterial color="#92704c" flatShading roughness={1} /></instancedMesh>
  </group>
}

function treePositions(features: Feature[], houses: Building[]) {
  const mapped = features.flatMap((feature) => {
    if (feature.type !== 'trees') return []
    if ('source' in feature && feature.source === 'OpenStreetMap' && feature.tags.natural !== 'tree') return []
    if (feature.geometry?.length) return featurePoints(feature)
    if (!('count' in feature) || !feature.count) return [[feature.x ?? 0, feature.z ?? 0] as [number, number]]
    return Array.from({ length: Math.min(feature.count, 24) }, (_, index) => {
      const angle = index * 2.399
      const radius = 13 + (index % 5) * 3
      return [(feature.x ?? 0) + Math.cos(angle) * radius, (feature.z ?? 0) + Math.sin(angle) * radius] as [number, number]
    })
  })
  const illustrative = houses.filter((house) => house.illustrative && house.courtyard).filter((_, index) => index % 3 === 0).map((house) => [house.x + house.width * 0.65, house.z + house.depth * 0.7] as [number, number])
  return [...mapped, ...illustrative]
}

function Ground() {
  return <>
    <mesh rotation-x={-Math.PI / 2} position-y={-0.8}>
      <planeGeometry args={[1800, 1800]} /><meshStandardMaterial color="#d9dfc1" roughness={1} />
    </mesh>
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.75, 0]}>
      <circleGeometry args={[800, 96]} /><meshStandardMaterial color="#d5dfbc" roughness={1} />
    </mesh>
  </>
}

function TaggableHouseMarkers({ buildings, language, freeExplore, onTagHouse, taggedHouses }: { buildings: CustomBuilding[]; language: Language; freeExplore: boolean; onTagHouse: (building: CustomBuilding) => void; taggedHouses: Record<string, string> }) {
  if (!freeExplore) return null
  return <>{buildings.filter((building) => building.kind === 'house').map((building) => {
    const tag = taggedHouses[building.id]
    return <Html key={building.id} position={[building.x, 12, building.z]} center distanceFactor={145} zIndexRange={[12, 1]}>
      <button className={`house-tag-marker${tag ? ' tagged' : ''}`} onClick={(event) => { event.stopPropagation(); onTagHouse(building) }}>
        {tag ?? (language === 'hi' ? 'नाम जोड़ें' : 'Add name')}
      </button>
    </Html>
  })}</>
}

function IllustrativeLabels({ labels, language }: { labels: Array<{ id: string; x: number; z: number; count: number }>; language: Language }) {
  return <>{labels.map((label) => <Html key={label.id} position={[label.x, 22, label.z]} center distanceFactor={190}>
    <span className="illustrative-label">{language === 'hi' ? `उदाहरण के घर · ${label.count}` : `ILLUSTRATIVE HOMES · ${label.count}`}</span>
  </Html>)}</>
}

export default function VillageScene({ features, samples, buildings: customBuildings, illustrativeClusters, language, freeExplore, onTagHouse, taggedHouses }: { features: MapFeature[]; samples: CustomSceneFeature[]; buildings: CustomBuilding[]; illustrativeClusters: IllustrativeCluster[]; language: Language; freeExplore: boolean; onTagHouse: (building: CustomBuilding) => void; taggedHouses: Record<string, string> }) {
  const allFeatures = useMemo<Feature[]>(() => [...features, ...samples], [features, samples])
  const structures = useMemo(() => [
    ...features.map(fromMap).filter((building): building is Building => building !== null),
    ...customBuildings.map(fromCustom),
  ], [features, customBuildings])
  const anchors = useMemo(() => structures.filter((building) => building.kind === 'school' || building.kind === 'temple'), [structures])
  const cluster = useMemo(() => createClusterHomes(anchors, structures, illustrativeClusters, allFeatures), [anchors, structures, illustrativeClusters, allFeatures])
  const landmarkBuildings = useMemo(() => structures.filter((building) => building.kind !== 'house'), [structures])
  const houses = useMemo(() => [...structures.filter((building) => building.kind === 'house'), ...cluster.homes], [structures, cluster.homes])
  const trees = useMemo(() => treePositions(allFeatures, cluster.homes), [allFeatures, cluster.homes])
  const sampleHomes = useMemo(() => customBuildings.filter((building) => building.kind === 'house' && building.illustrative), [customBuildings])
  const labels = useMemo(() => {
    if (!sampleHomes.length) return cluster.labels
    const averageX = sampleHomes.reduce((sum, building) => sum + building.x, 0) / sampleHomes.length
    const averageZ = sampleHomes.reduce((sum, building) => sum + building.z, 0) / sampleHomes.length
    return [...cluster.labels, { id: 'sample-village-homes', x: averageX, z: averageZ, count: sampleHomes.length }]
  }, [cluster.labels, sampleHomes])
  return <>
    <color attach="background" args={['#d9e5df']} />
    <Sky distance={14000} sunPosition={[2, 3, -2]} turbidity={6} rayleigh={1.4} mieCoefficient={0.005} />
    <ambientLight intensity={1.6} color="#fff8e9" />
    <hemisphereLight args={['#d5e9ff', '#9a916a', 1.5]} />
    <directionalLight position={[-180, 300, 190]} intensity={2.4} color="#fff0d3" />
    <Ground />
    <FieldPatches features={allFeatures} />
    <WoodlandPatches features={allFeatures} />
    <WaterPatches features={allFeatures} />
    <LinearFeatures features={allFeatures} type="roads" />
    <LinearFeatures features={allFeatures} type="water" />
    <HouseVillage houses={houses} />
    <LandmarkBuildings buildings={landmarkBuildings} language={language} />
    <TreeBatch positions={trees} />
    <IllustrativeLabels labels={labels} language={language} />
    <TaggableHouseMarkers buildings={customBuildings} language={language} freeExplore={freeExplore} onTagHouse={onTagHouse} taggedHouses={taggedHouses} />
  </>
}
