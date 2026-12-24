import type { Language } from '../../data'

interface AboutSectionProps {
  language: Language
  landmarkCount: number
  houseCount: number
}

export default function AboutSection({ language, landmarkCount, houseCount }: AboutSectionProps) {
  const isHindi = language === 'hi'

  return (
    <section className="page-section about-section" id="about">
      <div className="page-inner">
        <p className="eyebrow"><span>01</span> · {isHindi ? 'गाँव का परिचय' : 'VILLAGE PROFILE'}</p>
        <h2 className="section-heading">
          {isHindi ? 'बसुदेवा के बारे में' : 'About Basudewa'}<span className="title-period">.</span>
        </h2>
        <p className="about-intro">
          {isHindi
            ? 'बसुदेवा, जिसे आधिकारिक अभिलेखों में आम तौर पर बसदेवा लिखा जाता है, बलिया तहसील और ज़िले, उत्तर प्रदेश का एक ग्रामीण ग्राम पंचायत गाँव है। इसे चितबड़ा गाँव (चितबरागाँव) डाक क्षेत्र, पिन 221713 से सेवाएँ मिलती हैं।'
            : 'Basudewa (commonly spelled Basdewa in official records) is a rural Gram Panchayat village in Ballia Tehsil, Ballia district, Uttar Pradesh, served by the Chitbara Gaon (Chitbaragaon) postal area, PIN 221713.'}
        </p>

        <div className="village-stats" aria-label={isHindi ? 'गाँव के आँकड़े' : 'Village statistics'}>
          <div className="stat-tile"><strong>2,776</strong><span>{isHindi ? '2011 निवासी' : 'Residents in 2011'}</span></div>
          <div className="stat-tile"><strong>406</strong><span>{isHindi ? 'परिवार' : 'Households'}</span></div>
          <div className="stat-tile"><strong>{landmarkCount}</strong><span>{isHindi ? 'प्रमुख स्थान' : 'Mapped landmarks'}</span></div>
          <div className="stat-tile"><strong>{houseCount}</strong><span>{isHindi ? 'टैग किए गए घर' : 'Labeled houses'}</span></div>
        </div>

        <div className="overview-wrap">
          <div className="overview-heading"><span>{isHindi ? 'त्वरित जानकारी' : 'QUICK OVERVIEW'}</span><i /></div>
          <table className="overview-table">
            <tbody>
              <tr><th>{isHindi ? 'गाँव / पंचायत' : 'Village / Panchayat'}</th><td>Basudewa / Basdewa · {isHindi ? 'जनगणना कोड' : 'Census code'} 198832</td></tr>
              <tr><th>{isHindi ? 'निकटतम नगर / डाक केंद्र' : 'Nearest town / post hub'}</th><td>{isHindi ? 'चितबड़ा गाँव (नगर पंचायत, “बड़का गाँव” उपनाम)' : 'Chitbara Gaon (Nagar Panchayat, nicknamed “Badka Gaon”)'}</td></tr>
              <tr><th>{isHindi ? 'तहसील और ज़िला' : 'Tehsil and district'}</th><td>{isHindi ? 'बलिया तहसील, बलिया ज़िला, उत्तर प्रदेश' : 'Ballia Tehsil, Ballia district, Uttar Pradesh'}</td></tr>
              <tr><th>{isHindi ? 'पिन कोड' : 'PIN code'}</th><td>221713 · {isHindi ? 'बलिया डाक मंडल, गोरखपुर क्षेत्र, उत्तर प्रदेश सर्किल' : 'Ballia Postal Division, Gorakhpur Region, UP Circle'}</td></tr>
              <tr><th>{isHindi ? 'लगभग निर्देशांक' : 'Approx. coordinates'}</th><td>25.7215° N, 83.9878° E</td></tr>
              <tr><th>{isHindi ? 'भाषाएँ' : 'Languages'}</th><td>{isHindi ? 'भोजपुरी (बोली जाने वाली), हिंदी (आधिकारिक)' : 'Bhojpuri (spoken), Hindi (official)'}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="about-blocks">
          <article>
            <span>01</span>
            <h3>{isHindi ? 'जनसंख्या' : 'People & population'}</h3>
            <p>
              {isHindi
                ? '2011 की जनगणना में 406 परिवारों में 2,776 निवासी दर्ज थे। 2026 का एक तृतीय-पक्ष अनुमान लगभग 3,384 लोग और 521 परिवार बताता है; यह आधिकारिक गणना नहीं है।'
                : 'The 2011 Census recorded 2,776 residents in 406 households. A third-party estimate for 2026 is about 3,384 people and 521 households. This estimate is not an official count.'}
            </p>
          </article>
          <article>
            <span>02</span>
            <h3>{isHindi ? 'अर्थव्यवस्था और जीवनशैली' : 'Economy & everyday life'}</h3>
            <p>
              {isHindi
                ? 'चितबड़ा गाँव के आसपास के पूर्वांचल के अधिकांश गाँवों की तरह, यहाँ का दैनिक जीवन खेती, छोटे स्थानीय व्यापार और पास के बाज़ारों या बलिया तक आने-जाने से जुड़ा है।'
                : 'Like most Purvanchal villages around Chitbara Gaon, daily life centres on agriculture, small local trade, and commuting to nearby markets or to Ballia.'}
            </p>
          </article>
          <article>
            <span>03</span>
            <h3>{isHindi ? 'आवागमन और सेवाएँ' : 'Connectivity & services'}</h3>
            <p>
              {isHindi
                ? 'इस क्षेत्र की डाक और कूरियर सेवाएँ पिन 221713 से चलती हैं। चितबड़ा गाँव रेल से जुड़ा है। आसपास के स्थानीय मंदिर और बाजार रोज़मर्रा की जीवन-सेवाओं का हिस्सा हैं।'
                : 'Mail and courier for the area use PIN 221713. Chitbara Gaon has rail connectivity and local temples and markets that support everyday life.'}
            </p>
          </article>
        </div>
      </div>
    </section>
  )
}
