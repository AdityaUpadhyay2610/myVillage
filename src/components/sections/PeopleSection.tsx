import type { DesignationTag, Language, PersonCardData } from '../../data'
import { DESIGNATION_OPTIONS, isProtectedPerson } from '../../lib/peopleApi'

interface PeopleSectionProps {
  language: Language
  people: PersonCardData[]
  onAddPerson: () => void
  onEditPerson: (person: PersonCardData) => void
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function getTagMeta(tag?: DesignationTag) {
  return DESIGNATION_OPTIONS.find((opt) => opt.value === (tag ?? 'member')) ?? DESIGNATION_OPTIONS[7]
}

export default function PeopleSection({
  language,
  people,
  onAddPerson,
  onEditPerson,
}: PeopleSectionProps) {
  const isHindi = language === 'hi'

  return (
    <section className="page-section people-section" id="people">
      <div className="people-ambient-orb orb-one" aria-hidden="true" />
      <div className="people-ambient-orb orb-two" aria-hidden="true" />
      <div className="people-ambient-orb orb-three" aria-hidden="true" />

      <div className="page-inner people-inner">
        <div className="people-header-row">
          <div>
            <p className="eyebrow"><span>02</span> · {isHindi ? 'गाँव के लोग' : 'COMMUNITY VOICES'}</p>
            <h2 className="section-heading">
              {isHindi ? 'लोग' : 'People'}<span className="title-period">.</span>
            </h2>
            <p className="section-lede">
              {isHindi
                ? 'गाँव के प्रतिनिधियों, शिक्षकों व सम्मानित सदस्यों के कार्ड जोड़ें (फ़ोटो 2 MB से कम)।'
                : 'Meet the people behind Basudewa — add community cards with designation labels and photos under 2 MB.'}
            </p>
          </div>

          <button type="button" className="add-person-btn" onClick={onAddPerson}>
            <span className="add-person-plus" aria-hidden="true">+</span>
            <span>{isHindi ? 'सदस्य जोड़ें' : 'Add person'}</span>
          </button>
        </div>

        <div className="people-glass-grid">
          {people.map((person) => {
            const tagMeta = getTagMeta(person.designationTag)
            const hasRealPhoto = Boolean(person.photo && !person.photo.includes('person-placeholder'))
            const displayName = isHindi ? person.name.hi : person.name.en
            const displayRole = isHindi ? person.role.hi : person.role.en
            const displayMessage = isHindi ? person.message.hi : person.message.en
            const isCreator = isProtectedPerson(person.id)

            return (
              <article
                className={`person-glass-card${isCreator ? ' is-creator' : ''}${person.placeholder ? ' is-placeholder' : ''}`}
                key={person.id}
              >
                <div className="glass-card-top">
                  <div className={`glass-avatar${isCreator ? ' creator-ring' : ''}`}>
                    {hasRealPhoto ? (
                      <img src={person.photo as string} alt={displayName} />
                    ) : (
                      <span>{person.placeholder ? '?' : getInitials(person.name.en)}</span>
                    )}
                  </div>

                  {isCreator ? (
                    <span
                      className="glass-lock-badge"
                      title={isHindi ? 'यह कार्ड सुरक्षित और लॉक है' : 'This creator card is locked'}
                      aria-label={isHindi ? 'लॉक किया गया कार्ड' : 'Locked creator card'}
                    >
                      🔒
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="glass-edit-btn"
                      onClick={() => onEditPerson(person)}
                      title={isHindi ? 'संपादित करें / फ़ोटो बदलें' : 'Edit card / upload photo'}
                      aria-label={isHindi ? `${displayName} संपादित करें` : `Edit ${displayName}`}
                    >
                      ✎
                    </button>
                  )}
                </div>

                <div className="glass-badge-row">
                  <span className={`designation-badge tag-${person.designationTag ?? 'member'}`}>
                    <i aria-hidden="true">{tagMeta.icon}</i>
                    {displayRole}
                  </span>
                  {isCreator && (
                    <span className="default-chip">
                      {isHindi ? 'मुख्य' : 'Creator'}
                    </span>
                  )}
                </div>

                <h3 className="glass-person-name">{displayName}</h3>

                {displayMessage && (
                  <p className="glass-person-message">“{displayMessage}”</p>
                )}

                {person.placeholder && (
                  <button
                    type="button"
                    className="glass-fill-btn"
                    onClick={() => onEditPerson(person)}
                  >
                    {isHindi ? '+ नाम व फ़ोटो जोड़ें' : '+ Add name & photo'}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
