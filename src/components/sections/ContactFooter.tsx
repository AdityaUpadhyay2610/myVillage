import type { ContactData, Language } from '../../data'
import VisitorCounter from '../VisitorCounter'

interface ContactFooterProps {
  language: Language
  contactData: ContactData | null
  visitCount: number | null
  onOpenMap: () => void
}

export default function ContactFooter({
  language,
  contactData,
  visitCount,
  onOpenMap,
}: ContactFooterProps) {
  const isHindi = language === 'hi'

  return (
    <footer className="page-section contact-section" id="contact-footer">
      <div className="page-inner contact-inner">
        <div className="contact-mark">B.</div>
        <div className="contact-heading">
          <p className="eyebrow"><span>03</span> · {isHindi ? 'संपर्क' : 'GET IN TOUCH'}</p>
          <h2>{contactData ? (isHindi ? contactData.village.hi : contactData.village.en) : 'Basudewa (Basdewa)'}</h2>
          <p>{contactData ? (isHindi ? contactData.address.hi : contactData.address.en) : 'Ballia, Uttar Pradesh 221713, India'}</p>
        </div>
        <div className="contact-details">
          <div>
            <small>{isHindi ? 'ईमेल' : 'EMAIL'}</small>
            <span>{contactData ? contactData.email[language] : isHindi ? 'ईमेल जोड़ें' : 'Add contact email'}</span>
          </div>
          <div>
            <small>{isHindi ? 'फ़ोन' : 'PHONE'}</small>
            <span>{contactData ? contactData.phone[language] : isHindi ? 'फ़ोन नंबर जोड़ें' : 'Add contact phone'}</span>
          </div>
          <button type="button" className="footer-map-trigger" onClick={onOpenMap}>
            {isHindi ? 'इंटरैक्टिव उपग्रह नक्शा खोलें ↗' : 'Open interactive satellite map ↗'}
          </button>
          <a
            href={
              contactData?.mapUrl ||
              'https://www.openstreetmap.org/?mlat=25.7214977&mlon=83.98780435#map=16/25.7214977/83.98780435'
            }
            target="_blank"
            rel="noreferrer"
          >
            {isHindi ? 'ओपनस्ट्रीटमैप पर देखें ↗' : 'View on OpenStreetMap ↗'}
          </a>
        </div>
        <div className="contact-bottom">
          <span>{isHindi ? 'आदित्य उपाध्याय द्वारा निर्मित' : 'Developed by Aditya Upadhyay'}</span>
          <VisitorCounter count={visitCount} language={language} variant="footer" />
          <span>{isHindi ? 'बलिया · उत्तर प्रदेश · भारत' : 'BALLIA · UTTAR PRADESH · INDIA'}</span>
        </div>
      </div>
    </footer>
  )
}
