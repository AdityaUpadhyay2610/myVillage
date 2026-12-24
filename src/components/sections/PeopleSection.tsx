import type { Language, PeopleData } from '../../data'

interface PeopleSectionProps {
  language: Language
  peopleData: PeopleData | null
}

export default function PeopleSection({ language, peopleData }: PeopleSectionProps) {
  const isHindi = language === 'hi'

  return (
    <section className="page-section people-section" id="people">
      <div className="page-inner">
        <p className="eyebrow"><span>02</span> · {isHindi ? 'गाँव के लोग' : 'COMMUNITY VOICES'}</p>
        <h2 className="section-heading">
          {isHindi ? 'लोग' : 'People'}<span className="title-period">.</span>
        </h2>
        <p className="section-lede">
          {isHindi
            ? 'गाँव के लोगों की आवाज़ें, उनके नाम और स्वीकृत संदेश यहाँ जोड़ें।'
            : 'Add the names and approved words of people who represent the village.'}
        </p>
        <div className="people-grid">
          {peopleData?.people.map((person) => (
            <article className="person-card" key={person.id}>
              <div className="person-photo">
                <img
                  src={person.photo || '/images/person-placeholder.svg'}
                  alt={
                    person.placeholder
                      ? isHindi ? 'फोटो उपलब्ध नहीं' : 'Photo not provided'
                      : isHindi ? person.name.hi : person.name.en
                  }
                />
                <span>
                  {person.placeholder
                    ? isHindi ? 'जानकारी बाकी' : 'DETAILS PENDING'
                    : isHindi ? 'गाँव की आवाज़' : 'VILLAGE VOICE'}
                </span>
              </div>
              <div className="person-copy">
                <p>{isHindi ? person.role.hi : person.role.en}</p>
                <h3>{isHindi ? person.name.hi : person.name.en}</h3>
                <blockquote>“{isHindi ? person.message.hi : person.message.en}”</blockquote>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
