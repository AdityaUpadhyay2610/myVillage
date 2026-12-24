import type { HouseRecord, Language, NellaAction, NellaSource, VillageLandmark } from '../data'
import { trySolveMath } from './nellaMath'
import { buildGoogleSearchUrl, lookupWebAnswer } from './nellaWeb'
import { checkRateLimit, sanitizeExternalUrl, sanitizeText } from './security'

const NELLA_API_URL = import.meta.env.VITE_NELLA_API_URL as string | undefined

export function detectHindi(text: string): boolean {
  if (/[\u0900-\u097F]/.test(text)) return true
  const hinglishWords =
    /\b(kaha|kahan|hai|dikhao|mera|meri|ghar|mandir|school|batao|kaise|kya|madad|chalo|namaste|shukriya|parivar|naam|tasveer|photo|nakshe|gaav|gaon|kaun|kitna|hota)\b/i
  return hinglishWords.test(text)
}

function normalize(text: string): string {
  return text.toLowerCase().trim()
}

export interface NellaReply {
  text: string
  actions: NellaAction[]
  source?: NellaSource
}

export interface NellaContext {
  landmarks: VillageLandmark[]
  houses: HouseRecord[]
  uiLanguage: Language
  mapOpen: boolean
}

export async function askNella(query: string, ctx: NellaContext): Promise<NellaReply> {
  const safeQuery = sanitizeText(query, 280)
  const useHi = detectHindi(safeQuery) || (!/[a-z]/i.test(safeQuery) && ctx.uiLanguage === 'hi')

  if (!safeQuery) {
    return {
      text: useHi ? 'कृपया अपना प्रश्न लिखें।' : 'Please type a question.',
      actions: [],
    }
  }

  // 1. Check live map actions, landmarks, saved houses, and village profile first (instant)
  const local = runLocalNellaEngine(safeQuery, ctx)
  if (local.matched) {
    return { text: local.text, actions: local.actions, source: local.source }
  }

  // 2. Safe offline math, percentage, unit conversion & equation solver (instant, exact)
  const math = trySolveMath(safeQuery, useHi)
  if (math) {
    return { text: math.text, actions: [] }
  }

  // Rate limit external web/AI calls to stop automated spam/flooding
  const webQuota = checkRateLimit({ key: 'nella-web', maxAttempts: 12, windowMs: 60_000 })
  if (!webQuota.allowed) {
    return {
      text: useHi
        ? `कृपया ${webQuota.retryAfterSeconds} सेकंड रुकें और फिर वेब खोज करें। तब तक आप नक्शा या गणित प्रश्न पूछ सकते हैं!`
        : `Please wait ${webQuota.retryAfterSeconds}s before making another web search. Map & math questions still work instantly!`,
      actions: [],
    }
  }

  // 3. Optional free LLM proxy (Gemini / Groq free tier) when configured via VITE_NELLA_API_URL
  if (NELLA_API_URL && navigator.onLine) {
    try {
      const response = await fetch(NELLA_API_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: safeQuery,
          language: useHi ? 'hi' : ctx.uiLanguage,
          landmarks: ctx.landmarks.map((l) => ({ id: l.id, en: l.name.en, hi: l.name.hi })),
          houses: ctx.houses.map((h) => ({ id: h.id, name: h.familyName, hi: h.familyNameHi })),
        }),
        signal: AbortSignal.timeout(9000),
      })
      if (response.ok) {
        const data = (await response.json()) as { reply?: string; source?: NellaSource }
        if (data.reply) {
          const safeSourceUrl = sanitizeExternalUrl(data.source?.url)
          return {
            text: data.reply,
            source:
              data.source && safeSourceUrl
                ? { ...data.source, url: safeSourceUrl }
                : undefined,
            actions: [],
          }
        }
      }
    } catch {
      // Fall through to free live web search below
    }
  }

  // 4. Online live web search via Wikipedia (EN / HI full-text search) & DuckDuckGo Instant Answer
  const web = await lookupWebAnswer(safeQuery, useHi)
  if (web) {
    const safeSourceUrl = sanitizeExternalUrl(web.source.url)
    return {
      text: web.text,
      source: safeSourceUrl ? { ...web.source, url: safeSourceUrl } : undefined,
      actions: [],
    }
  }

  // 5. Fallback with direct live web search link when online
  const isOnline = typeof navigator !== 'undefined' && navigator.onLine
  if (isOnline) {
    return {
      text: useHi
        ? `मुझे "${safeQuery}" का संक्षिप्त सार नहीं मिला, लेकिन आप नीचे क्लिक करके सीधे वेब पर ताज़ा उत्तर खोज सकते हैं!`
        : `I couldn't pull a direct summary for "${safeQuery}", so here's a live Google search link for the latest web answers:`,
      source: {
        title: safeQuery,
        url: buildGoogleSearchUrl(safeQuery),
        name: useHi ? 'Google पर खोजें' : 'Search on Google',
      },
      actions: [],
    }
  }

  return {
    text: useHi
      ? 'आप अभी ऑफ़लाइन हैं — मैं फिर भी गणित/समीकरण हल कर सकती हूँ और सहेजे गए बसुदेवा नक्शे में आपकी मदद कर सकती हूँ!'
      : "You're currently offline — I can still solve math & equations and guide you around the cached Basudewa map!",
    actions: [
      { type: 'fly_landmark', landmarkId: 'shiv-mandir-basudewa', label: useHi ? 'शिव मंदिर' : 'Shiv Mandir' },
      { type: 'toggle_street_view', label: useHi ? 'स्ट्रीट व्यू' : 'Street View' },
    ],
  }
}

interface LocalEngineResult extends NellaReply {
  matched: boolean
}

export function runLocalNellaEngine(query: string, ctx: NellaContext): LocalEngineResult {
  const q = normalize(query)
  const useHi = detectHindi(query) || (!/[a-z]/i.test(query) && ctx.uiLanguage === 'hi')
  const wordsCount = q.split(/\s+/).filter(Boolean).length
  const isMapIntent =
    /(where|show|find|go to|fly to|locate|near|map|basudewa|basdewa|village|कहाँ|दिखाओ|ले चलो|नक्श|गाँव)/i.test(q)

  // Greeting
  if (/^(hi|hello|hey|namaste|namaskar|hola|नमस्ते|प्रणाम|हैलो)[\s!.,?]*$/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'नमस्ते! मैं नेला हूँ — आपकी ऑनलाइन हिंदी/अंग्रेज़ी सहायक। मैं नक्शे में जगहें दिखा सकती हूँ, समीकरण हल कर सकती हूँ (जैसे 2x + 5 = 15), और लाइव वेब से जानकारी खोज सकती हूँ!'
        : "Hi! I'm Nella — your online EN/HI assistant. I can control the map, solve math & equations (like 2x + 5 = 15), and search the live web for answers!",
      actions: ctx.mapOpen
        ? []
        : [{ type: 'open_map', label: useHi ? 'नक्शा खोलें' : 'Open map' }],
    }
  }

  // Personal identity questions about Nella
  if (/(who are you|your name|what can you do|about you|tum kaun ho|aapka naam|तुम कौन हो|आप कौन हैं|तुम्हारा नाम)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'मेरा नाम नेला (Nella) है — मैं बसुदेवा 3D मानचित्र की ऑनलाइन हिंदी/अंग्रेज़ी सहायक हूँ। मैं: (1) मंदिर, स्कूल और घर दिखाती हूँ, (2) स्ट्रीट व्यू व लाइव GPS चालू करती हूँ, (3) गणित/समीकरण हल करती हूँ, और (4) वेब से जानकारी खोजती हूँ।'
        : "I'm Nella, the online bilingual (EN/HI) assistant for the Basudewa 3D map. I can: (1) guide you to temples, school & family houses, (2) toggle live GPS & Street View, (3) solve math & equations, and (4) search the web for answers.",
      actions: [],
    }
  }

  // Match specific Basudewa village landmarks (avoid catching generic web questions like "best school in India")
  const specificLandmarks: Array<{ id: string; patterns: RegExp; requiresMapContext?: boolean }> = [
    { id: 'shiv-mandir-basudewa', patterns: /shiv\s*mandir|शिव\s*मंदिर|बासुदेव/i },
    { id: 'durga-mata-mandir', patterns: /durga\s*mata|दुर्गा\s*माता/i },
    { id: 'kali-mata-mandir', patterns: /kali\s*mata|काली\s*माता/i },
    { id: 'sadguru-ashram-guruji-basdeva', patterns: /sadguru|गुरुजी|सद्गुरु|guruji/i },
    { id: 'sadhu-baba-mandir', patterns: /sadhu\s*baba|साधु\s*बाबा/i },
    { id: 'prathamik-school', patterns: /prathamik|प्राथमिक\s*स्कूल|village school|\bschool\b|स्कूल/i, requiresMapContext: true },
    { id: 'basdewa', patterns: /\bbasdewa\b|बसदेवा/i, requiresMapContext: true },
    { id: 'basudewa', patterns: /\bbasudewa\b|बसुदेवा/i, requiresMapContext: true },
  ]

  for (const item of specificLandmarks) {
    if (!item.patterns.test(q)) continue
    if (item.requiresMapContext && !isMapIntent && wordsCount > 3 && !/prathamik|प्राथमिक/i.test(q)) {
      continue
    }
    const lm = ctx.landmarks.find((l) => l.id === item.id)
    if (lm) {
      const title = useHi ? lm.name.hi : lm.name.en
      const story = useHi ? lm.story.hi : lm.story.en
      return {
        matched: true,
        text: `${title}: ${story}`,
        actions: [
          {
            type: 'fly_landmark',
            landmarkId: lm.id,
            label: useHi ? `${lm.name.hi} पर जाएँ` : `Go to ${lm.name.en}`,
          },
        ],
      }
    }
  }

  // Search saved Family Houses
  const matchedHouse = ctx.houses.find((house) => {
    const en = house.familyName.toLowerCase()
    const hn = (house.familyNameHi ?? '').toLowerCase()
    return (
      (en.length >= 3 && q.includes(en)) ||
      (hn.length >= 2 && q.includes(hn)) ||
      en
        .split(/\s+/)
        .some((word) => word.length >= 4 && word !== 'family' && word !== 'house' && q.includes(word))
    )
  })
  if (matchedHouse) {
    const displayName = useHi ? matchedHouse.familyNameHi || matchedHouse.familyName : matchedHouse.familyName
    return {
      matched: true,
      text: useHi
        ? `मुझे नक्शे पर "${displayName}" मिल गया है। आप नीचे क्लिक करके वहाँ उड़ान भर सकते हैं और फ़ोटो देख सकते हैं।`
        : `I found "${displayName}" on the map. Tap below to fly there and view its photo or notes.`,
      actions: [
        {
          type: 'fly_house',
          houseId: matchedHouse.id,
          label: useHi ? `${displayName} दिखाएँ` : `Fly to ${displayName}`,
        },
      ],
    }
  }

  // Live location
  if (/(my location|live location|show.*gps|locate me|where am i|मेरी स्थिति|लोकेशन दिखाओ|मैं कहाँ हूँ)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'मैं आपका लाइव GPS लोकेशन नक्शे पर दिखा सकती हूँ। नीचे "मेरी स्थिति" दबाएँ और लोकेशन अनुमति दें।'
        : 'I can show your live GPS position on the village map. Tap below and allow location permission in your browser.',
      actions: [{ type: 'locate_user', label: useHi ? 'मेरी स्थिति दिखाएँ' : 'Show my location' }],
    }
  }

  // Street view
  if (/(street\s*view|lane view|स्ट्रीट व्यू|गली दृश्य|सड़क दृश्य)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'गूगल स्ट्रीट व्यू अभी बसुदेवा गाँव में उपलब्ध नहीं है, लेकिन आप हमारे बिल्ट-इन 3D लेन व्यू में गाँव की गलियों में घूम सकते हैं और अपलोड की गई फ़ोटो देख सकते हैं।'
        : "Google Street View doesn't cover Basudewa village yet, so you can glide through our built-in 3D Street View lane camera and view uploaded community photos.",
      actions: [{ type: 'toggle_street_view', label: useHi ? 'स्ट्रीट व्यू शुरू करें' : 'Start Street View' }],
    }
  }

  // Add house / label / upload photo
  if (/(add house|label.*house|family house|upload.*photo|5\s*mb|घर जोड़|लेबल कैसे|फ़ोटो अपलोड)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'किसी भी घर को नाम देने या फ़ोटो (5 MB तक JPEG/PNG/WebP) जोड़ने के लिए "घर जोड़ें" चालू करें और छत पर क्लिक करें। स्कूल और मंदिर पहले से अलग रखे गए हैं।'
        : 'To label any home as a Family House or upload a photo (JPEG, PNG, or WebP up to 5 MB), turn on "Add house" and tap a roof on the satellite map. School and temples are automatically excluded.',
      actions: [{ type: 'toggle_add_house', label: useHi ? 'घर जोड़ें मोड खोलें' : 'Enable Add house' }],
    }
  }

  // Offline download
  if (/(save offline|offline map|download map|no internet|ऑफ़लाइन सहेज|नक्शा डाउनलोड)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'बसुदेवा के उपग्रह टाइल (ज़ूम 14–17), गाँव का डेटा और घर के लेबल को इंटरनेट के बिना देखने के लिए "ऑफ़लाइन सहेजें" बटन दबाएँ।'
        : 'Tap "Save offline" to pre-download Basudewa satellite tiles (zoom 14–17) along with village data and saved house labels for offline viewing.',
      actions: [{ type: 'save_offline', label: useHi ? 'ऑफ़लाइन सहेजें' : 'Save map offline' }],
    }
  }

  // 3D / 2D toggle
  if (/(\b3d\b|\b2d\b).*(view|mode|map|toggle|switch|दृश्य|बदलो)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'मैं नक्शे को 3D और 2D दृश्य के बीच बदल सकती हूँ।'
        : 'I can switch the map between tilted 3D and top-down 2D view.',
      actions: [{ type: 'toggle_3d', label: useHi ? '3D / 2D बदलें' : 'Toggle 3D / 2D' }],
    }
  }

  // Direct village profile facts
  if (/(pin\s*code|pincode|postal|census|population of basudewa|पिन कोड|जनसंख्या)/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'बसुदेवा (बसदेवा) उत्तर प्रदेश के बलिया तहसील और ज़िले का ग्राम पंचायत गाँव है। डाक क्षेत्र: चितबड़ा गाँव, पिन कोड: 221713। 2011 की जनगणना में 406 परिवार और 2,776 निवासी दर्ज थे।'
        : 'Basudewa (Basdewa) is a Gram Panchayat village in Ballia Tehsil, Ballia district, UP. Post office: Chitbara Gaon (PIN 221713). The 2011 Census recorded 2,776 residents across 406 households.',
      actions: [],
    }
  }

  // Polite acknowledgements
  if (/^(thanks|thank you|shukriya|dhanyavad|ok|okay|nice|great|धन्यवाद|शुक्रिया|ठीक है)[\s!.,]*$/i.test(q)) {
    return {
      matched: true,
      text: useHi
        ? 'आपका स्वागत है! कुछ और पूछना हो — नक्शा, समीकरण या कोई वेब प्रश्न — तो बेझिझक पूछें।'
        : "You're welcome! Ask me anytime about the map, equations, or anything from the web.",
      actions: [],
    }
  }

  return { matched: false, text: '', actions: [] }
}
