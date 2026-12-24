import { lazy, Suspense } from 'react'
import type { HouseRecord, Language, MapViewConfig, OsmBuildingNode, VillageLandmark } from '../../data'
import VisitorCounter from '../VisitorCounter'

const VillageSatelliteMap = lazy(() => import('../map/VillageSatelliteMap'))

interface HeroSectionProps {
  loading: boolean
  language: Language
  defaultView: MapViewConfig
  landmarks: VillageLandmark[]
  osmBuildings: OsmBuildingNode[]
  savedHouses: HouseRecord[]
  visitCount: number | null
  onOpenMap: () => void
  onScrollToAbout: () => void
}

export default function HeroSection({
  loading,
  language,
  defaultView,
  landmarks,
  osmBuildings,
  savedHouses,
  visitCount,
  onOpenMap,
  onScrollToAbout,
}: HeroSectionProps) {
  const isHindi = language === 'hi'

  return (
    <section className="hero-section" id="welcome">
      <div className="hero-map-layer" aria-hidden="true">
        {!loading && (
          <Suspense fallback={<div className="hero-map-fallback" />}>
            <VillageSatelliteMap
              defaultView={defaultView}
              landmarks={landmarks}
              osmBuildings={osmBuildings}
              savedHouses={savedHouses}
              language={language}
              interactive={false}
              showBuildings3D
              showStaticHint
            />
          </Suspense>
        )}
      </div>
      <div className="hero-scrim" aria-hidden="true" />

      <div className="hero-content">
        <div className="hero-copy">
          <p className="eyebrow"><span>01</span> · {isHindi ? 'बलिया का एक गाँव' : 'A VILLAGE IN BALLIA'}</p>
          <h1>
            {isHindi ? (
              <>बसुदेवा<span className="title-period">.</span></>
            ) : (
              <>Basudewa<span className="title-period">.</span></>
            )}
          </h1>
          <p className="hero-summary">
            {isHindi
              ? 'बलिया, उत्तर प्रदेश में बसुदेवा गाँव का 3D उपग्रह नक्शा — मंदिर, विद्यालय, परिवार के घर, लाइव लोकेशन और ऑफ़लाइन दृश्य।'
              : 'An offline-ready 3D satellite map of Basudewa village in Ballia, UP — temples, school, family house labels, live GPS, and Street View.'}
          </p>
          <div className="hero-actions">
            <button type="button" className="open-map-cta" onClick={onOpenMap}>
              <span className="cta-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                  <line x1="9" y1="3" x2="9" y2="18" />
                  <line x1="15" y1="6" x2="15" y2="21" />
                </svg>
              </span>
              <span>{isHindi ? 'नक्शा खोलें' : 'Open map'}</span>
            </button>

            <button type="button" className="about-scroll-link" onClick={onScrollToAbout}>
              <span>{isHindi ? 'गाँव के बारे में' : 'About Basudewa'}</span>
              <i aria-hidden="true">↓</i>
            </button>
          </div>
          <div className="hero-meta-row">
            <p className="hero-coords">25.7215° N&nbsp; / &nbsp;83.9878° E&nbsp; · &nbsp;PIN 221713</p>
            <VisitorCounter count={visitCount} language={language} variant="hero" />
          </div>
        </div>
      </div>

      <button
        type="button"
        className="hero-map-click-badge"
        onClick={onOpenMap}
        aria-label={isHindi ? 'इंटरैक्टिव उपग्रह नक्शा खोलें' : 'Open interactive satellite map'}
      >
        <span className="badge-pulse" aria-hidden="true" />
        <span>{isHindi ? 'ज़ूम, GPS व स्ट्रीट व्यू के लिए नक्शा खोलें ↗' : 'Click Open map for GPS, Street View & houses ↗'}</span>
      </button>

      <button
        type="button"
        className="hero-scroll-cue"
        onClick={onScrollToAbout}
        aria-label={isHindi ? 'परिचय अनुभाग तक स्क्रॉल करें' : 'Scroll down to About section'}
      >
        <span className="scroll-cue-mouse" aria-hidden="true">
          <i />
        </span>
      </button>

      <div className="hero-attribution">
        <span>Imagery © Esri, Maxar, Earthstar Geographics</span>
      </div>
    </section>
  )
}
