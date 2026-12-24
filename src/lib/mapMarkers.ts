import type { Language, PlaceType, VillageLandmark } from '../data'

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function createLandmarkPinElement(
  landmark: VillageLandmark,
  language: Language,
  interactive: boolean,
  onSelect?: (landmark: VillageLandmark) => void,
): HTMLButtonElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = `sat-pin sat-pin-${landmark.kind} sat-align-${landmark.labelAlign ?? 'right'}${
    interactive ? ' sat-pin-interactive' : ''
  }`
  el.setAttribute('aria-label', language === 'hi' ? landmark.name.hi : landmark.name.en)
  if (!interactive) el.tabIndex = -1

  const iconSvg =
    landmark.kind === 'village'
      ? `<svg class="sat-pin-teardrop sat-pin-red" viewBox="0 0 28 36" width="24" height="31" aria-hidden="true">
          <path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 9.4 12.5 20.5 12.5 20.5S26.5 23.4 26.5 14C26.5 7.1 20.9 1.5 14 1.5z" fill="#e5483b" stroke="rgba(255,255,255,0.65)" stroke-width="1.2"/>
          <circle cx="14" cy="13.5" r="4.6" fill="#6b1b15" opacity="0.88"/>
        </svg>`
      : landmark.kind === 'school'
        ? `<svg class="sat-pin-teardrop sat-pin-white" viewBox="0 0 34 42" width="32" height="40" aria-hidden="true">
            <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.7 14.5 24 14.5 24S31.5 26.7 31.5 16C31.5 7.9 25.1 1.5 17 1.5z" fill="#f8fafb" stroke="rgba(34,51,46,0.45)" stroke-width="1.2"/>
            <circle cx="17" cy="15.8" r="10.2" fill="#60737c"/>
            <path d="M17 10.8L9.6 14.3 17 17.8l7.4-3.5L17 10.8zm-4.9 5.5v3.1c0 1.4 2.2 2.6 4.9 2.6s4.9-1.2 4.9-2.6v-3.1L17 18.7l-4.9-2.4z" fill="#f8fafb"/>
          </svg>`
        : landmark.kind === 'shrine'
          ? `<svg class="sat-pin-teardrop sat-pin-white" viewBox="0 0 34 42" width="32" height="40" aria-hidden="true">
              <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.7 14.5 24 14.5 24S31.5 26.7 31.5 16C31.5 7.9 25.1 1.5 17 1.5z" fill="#f8fafb" stroke="rgba(34,51,46,0.45)" stroke-width="1.2"/>
              <circle cx="17" cy="15.8" r="10.2" fill="#5e7278"/>
              <path d="M10.8 20.5h12.4v-1.8H10.8v1.8zm1.1-2.5h10.2v-4.2l-1.5-1.1v-2h-1.4v1.1L17 9.6l-2.2 2.2v-1.1h-1.4v2l-1.5 1.1V18zm3.9-2.6a1.2 1.2 0 1 1 2.4 0V18h-2.4v-2.6z" fill="#f8fafb"/>
            </svg>`
          : `<svg class="sat-pin-teardrop sat-pin-white" viewBox="0 0 34 42" width="32" height="40" aria-hidden="true">
              <path d="M17 1.5C8.9 1.5 2.5 7.9 2.5 16c0 10.7 14.5 24 14.5 24S31.5 26.7 31.5 16C31.5 7.9 25.1 1.5 17 1.5z" fill="#f8fafb" stroke="rgba(34,51,46,0.45)" stroke-width="1.2"/>
              <circle cx="17" cy="15.8" r="10.2" fill="none" stroke="#536d73" stroke-width="1.4"/>
              <text x="17" y="20.4" text-anchor="middle" font-size="13.5" font-weight="600" fill="#465f65" font-family="Noto Sans Devanagari, Nirmala UI, Mangal, serif">ॐ</text>
            </svg>`

  const labelTitle = escapeHtml(language === 'hi' ? landmark.name.hi : landmark.name.en)
  const labelSubtitle =
    landmark.kind === 'village'
      ? ''
      : escapeHtml(language === 'hi' ? landmark.name.en : landmark.name.hi)

  el.innerHTML = `
    <span class="sat-pin-label">
      <strong>${labelTitle}</strong>
      ${labelSubtitle ? `<small>${labelSubtitle}</small>` : ''}
    </span>
    <span class="sat-pin-anchor">${iconSvg}</span>
  `

  if (interactive && onSelect) {
    el.addEventListener('click', (event) => {
      event.stopPropagation()
      onSelect(landmark)
    })
  }

  return el
}

export function createHouseLabelElement(
  label: string,
  options: {
    named: boolean
    hasPhoto: boolean
    active: boolean
    placeType?: PlaceType
    addedBy?: string | null
    onClick: () => void
  },
): HTMLButtonElement {
  const placeType: PlaceType = options.placeType ?? 'house'
  const el = document.createElement('button')
  el.type = 'button'
  el.className = `house-map-label place-kind-${placeType}${options.named ? ' is-named' : ''}${
    options.hasPhoto ? ' has-photo' : ''
  }${options.active ? ' is-active' : ''}`
  const tooltip = options.addedBy ? `${label} · Added by ${options.addedBy}` : label
  el.setAttribute('aria-label', tooltip)
  el.title = tooltip

  const icon =
    placeType === 'school'
      ? '🎓'
      : placeType === 'temple'
        ? 'ॐ'
        : options.hasPhoto
          ? '📷'
          : '⌂'

  el.innerHTML = `
    <span class="house-label-icon" aria-hidden="true">${icon}</span>
    <span class="house-label-text">${escapeHtml(label)}</span>
  `

  el.addEventListener('click', (event) => {
    event.stopPropagation()
    options.onClick()
  })

  return el
}
