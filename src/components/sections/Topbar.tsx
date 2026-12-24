import type { Language } from '../../data'
import ScrollProgressBar from './ScrollProgressBar'

interface TopbarProps {
  language: Language
  scrolledPastHero: boolean
  onChangeLanguage: (lang: Language) => void
  onOpenMap: () => void
}

export default function Topbar({
  language,
  scrolledPastHero,
  onChangeLanguage,
  onOpenMap,
}: TopbarProps) {
  const isHindi = language === 'hi'

  return (
    <header className={`topbar${scrolledPastHero ? ' topbar-scrolled' : ' topbar-on-map'}`}>
      <ScrollProgressBar />
      <a className="brand-lockup" href="#welcome" aria-label={isHindi ? 'बसुदेवा, मुख्य पृष्ठ' : 'Basudewa, home'}>
        <span className="brand-mark">B</span>
        <span className="brand-copy">
          <b>BASUDEWA</b>
          <small>{isHindi ? 'बलिया · उत्तर प्रदेश' : 'BALLIA · UTTAR PRADESH'}</small>
        </span>
      </a>

      <nav className="primary-nav" aria-label={isHindi ? 'मुख्य अनुभाग' : 'Main sections'}>
        <a href="#welcome">{isHindi ? 'मुख्य पृष्ठ' : 'Home'}</a>
        <a href="#about">{isHindi ? 'परिचय' : 'About'}</a>
        <a href="#gallery">{isHindi ? 'गैलरी' : 'Gallery'}</a>
        <a href="#people">{isHindi ? 'लोग' : 'People'}</a>
        <a href="#contact-footer">{isHindi ? 'संपर्क' : 'Contact'}</a>
      </nav>

      <div className="topbar-side">
        <button type="button" className="nav-open-map-btn" onClick={onOpenMap}>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span>{isHindi ? 'नक्शा खोलें' : 'Open map'}</span>
        </button>

        <div className="language-switch" aria-label={isHindi ? 'भाषा चुनें' : 'Choose language'}>
          <button
            type="button"
            className={!isHindi ? 'selected' : ''}
            onClick={() => onChangeLanguage('en')}
            aria-pressed={!isHindi}
          >
            EN
          </button>
          <span />
          <button
            type="button"
            className={isHindi ? 'selected' : ''}
            onClick={() => onChangeLanguage('hi')}
            aria-pressed={isHindi}
          >
            हिं
          </button>
        </div>
      </div>
    </header>
  )
}
