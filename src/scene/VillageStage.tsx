import { Canvas } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { memo, useEffect, useMemo } from 'react'
import type { ISheet } from '@theatre/core'
import { SheetProvider } from '@theatre/r3f'
import { useThree } from '@react-three/fiber'
import type { CustomBuilding, CustomData, CustomStory, Language, VillageData } from '../data'
import VillageScene from './VillageScene'

function TourCamera({ sheet }: { sheet: ISheet }) {
  const camera = useThree((state) => state.camera)
  const tourCamera = useMemo(() => sheet.object('Tour Camera', { position: { x: 0, y: 290, z: 680 }, target: { x: 0, y: 0, z: 0 } }), [sheet])
  useEffect(() => {
    const apply = (value: typeof tourCamera.value) => {
      // eslint-disable-next-line react-hooks/immutability
      camera.position.set(value.position.x, value.position.y, value.position.z)
      camera.lookAt(value.target.x, value.target.y, value.target.z)
      camera.userData.tourTarget = [value.target.x, value.target.y, value.target.z]
      camera.updateProjectionMatrix()
    }
    apply(tourCamera.value)
    return tourCamera.onValuesChange(apply)
  }, [camera, tourCamera])
  return null
}

function ExploreControls({ reducedMotion }: { reducedMotion: boolean }) {
  const camera = useThree((state) => state.camera)
  const target = useMemo(() => camera.userData.tourTarget as [number, number, number] ?? [0, 0, 0], [camera])
  return <OrbitControls makeDefault enableDamping={!reducedMotion} dampingFactor={0.08} maxPolarAngle={Math.PI * 0.49} minDistance={90} maxDistance={1300} target={target} />
}

function PlaceMarkers({ stories, onSelect, language }: { stories: Array<CustomStory & { x: number; z: number }>; onSelect: (story: CustomStory) => void; language: Language }) {
  return <group>
    {stories.map((story, index) => <Html key={story.id} position={[story.x, 19, story.z]} center distanceFactor={175} zIndexRange={[10, 0]}>
      <button className="map-marker" aria-label={language === 'hi' ? `${story.name.hi} की कहानी खोलें` : `Open ${story.name.en} story`} onClick={(event) => { event.stopPropagation(); onSelect(story) }}>
        <span className="marker-stem" />
        <span className="marker-pin"><b>{String(index + 1).padStart(2, '0')}</b></span>
      </button>
    </Html>)}
  </group>
}

function VillageStage({ village, custom, samples, buildings, sheet, freeExplore, reducedMotion, language, onSelectStory, onTagHouse, taggedHouses }: { village: VillageData; custom: CustomData; samples: CustomData['sceneFeatures']; buildings: CustomBuilding[]; sheet: ISheet; freeExplore: boolean; reducedMotion: boolean; language: Language; onSelectStory: (story: CustomStory) => void; onTagHouse: (building: CustomBuilding) => void; taggedHouses: Record<string, string> }) {
  return <Canvas camera={{ position: [0, 290, 680], fov: 37, near: 1, far: 6000 }} dpr={[1, 1.3]} gl={{ antialias: false, powerPreference: 'low-power', alpha: false }}>
    <SheetProvider sheet={sheet}>
      <TourCamera sheet={sheet} />
      <VillageScene features={village.features} samples={samples} buildings={buildings} illustrativeClusters={custom.illustrativeClusters} language={language} freeExplore={freeExplore} onTagHouse={onTagHouse} taggedHouses={taggedHouses} />
      <PlaceMarkers stories={custom.items.filter((item): item is CustomStory & { x: number; z: number } => typeof item.x === 'number' && typeof item.z === 'number' && (village.status !== 'ready' || !item.sample))} onSelect={onSelectStory} language={language} />
      {freeExplore && <ExploreControls reducedMotion={reducedMotion} />}
    </SheetProvider>
  </Canvas>
}

export default memo(VillageStage)
