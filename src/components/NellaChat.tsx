import { useEffect, useRef, useState } from 'react'
import type { HouseRecord, Language, NellaAction, NellaMessage, VillageLandmark } from '../data'
import { askNella } from '../lib/nellaEngine'
import { sanitizeExternalUrl } from '../lib/security'

interface NellaChatProps {
  language: Language
  landmarks: VillageLandmark[]
  houses: HouseRecord[]
  mapOpen: boolean
  onExecuteAction: (action: NellaAction) => void
  onClose: () => void
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

function getSpeechRecognition(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export default function NellaChat({
  language,
  landmarks,
  houses,
  mapOpen,
  onExecuteAction,
  onClose,
}: NellaChatProps) {
  const isHindi = language === 'hi'
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const listRef = useRef<HTMLDivElement | null>(null)
  const seqRef = useRef(0)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])
  const [messages, setMessages] = useState<NellaMessage[]>(() => [
    {
      id: 'welcome-nella',
      role: 'nella',
      text: isHindi
        ? 'नमस्ते! मैं नेला (Nella) हूँ — आपकी हिंदी/अंग्रेज़ी सहायक। मैं नक्शा नियंत्रित कर सकती हूँ और वेब से गाँव/सामान्य जानकारी खोज सकती हूँ!'
        : "Hi! I'm Nella — your free EN/HI assistant. I can control the map and answer village or general questions from the web!",
      actions: [
        { type: 'fly_landmark', landmarkId: 'shiv-mandir-basudewa', label: isHindi ? 'शिव मंदिर' : 'Shiv Mandir' },
        { type: 'fly_landmark', landmarkId: 'prathamik-school', label: isHindi ? 'प्राथमिक स्कूल' : 'Prathamik School' },
        { type: 'locate_user', label: isHindi ? 'मेरी स्थिति' : 'My location' },
        { type: 'toggle_street_view', label: isHindi ? 'स्ट्रीट व्यू' : 'Street View' },
      ],
      timestamp: 0,
    },
  ])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim()
    if (!trimmed || busy) return
    setInput('')

    seqRef.current += 1
    const userSeq = seqRef.current
    const userMsg: NellaMessage = {
      id: `u-${userSeq}`,
      role: 'user',
      text: trimmed,
      timestamp: userSeq,
    }
    setMessages((prev) => [...prev, userMsg])
    setBusy(true)

    try {
      const reply = await askNella(trimmed, {
        landmarks,
        houses,
        uiLanguage: language,
        mapOpen,
      })
      seqRef.current += 1
      const replySeq = seqRef.current
      setMessages((prev) => [
        ...prev,
        {
          id: `n-${replySeq}`,
          role: 'nella',
          text: reply.text,
          actions: reply.actions,
          source: reply.source,
          timestamp: replySeq,
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  const handleVoice = () => {
    const SpeechRec = getSpeechRecognition()
    if (!SpeechRec || listening) return
    const recognition = new SpeechRec()
    recognition.lang = isHindi ? 'hi-IN' : 'en-IN'
    recognition.interimResults = false
    setListening(true)
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript
      if (transcript) void sendMessage(transcript)
    }
    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
    recognition.start()
  }

  const suggestions = isHindi
    ? ['शिव मंदिर कहाँ है?', 'बलिया का इतिहास', '15% of 2500']
    : ['Where is Shiv Mandir?', 'History of Ballia', '15% of 2500']

  const speechAvailable = typeof window !== 'undefined' && Boolean(getSpeechRecognition())

  return (
    <section
      className="nella-panel"
      role="dialog"
      aria-modal="false"
      aria-label={isHindi ? 'नेला चैट सहायक' : 'Nella chat assistant'}
    >
      <header className="nella-header">
        <div className="nella-identity">
          <span className="nella-avatar" aria-hidden="true">N</span>
          <div>
            <strong>Nella {isHindi ? '· नेला' : ''}</strong>
            <small className="nella-status-line">
              <i className={`nella-status-dot${online ? ' online' : ' offline'}`} aria-hidden="true" />
              {online
                ? isHindi
                  ? 'ऑनलाइन · वेब खोज'
                  : 'Online · Web search '
                : isHindi
                  ? 'ऑफ़लाइन · नक्शा '
                  : 'Offline · Map '}
            </small>
          </div>
        </div>
        <button
          type="button"
          className="panel-close-btn"
          onClick={onClose}
          aria-label={isHindi ? 'चैट बंद करें' : 'Close Nella chat'}
        >
          ×
        </button>
      </header>

      <div className="nella-messages" ref={listRef}>
        {messages.map((msg) => (
          <div key={msg.id} className={`nella-msg nella-msg-${msg.role}`}>
            <p className="nella-msg-text">{msg.text}</p>
            {msg.source && sanitizeExternalUrl(msg.source.url) && (
              <a
                className="nella-source-link"
                href={sanitizeExternalUrl(msg.source.url) as string}
                target="_blank"
                rel="noopener noreferrer"
              >
                {msg.source.name}: {msg.source.title} ↗
              </a>
            )}
            {msg.actions && msg.actions.length > 0 && (
              <div className="nella-msg-actions">
                {msg.actions.map((action, idx) => (
                  <button
                    key={`${msg.id}-${idx}`}
                    type="button"
                    onClick={() => onExecuteAction(action)}
                  >
                    {action.label} ↗
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="nella-msg nella-msg-nella nella-typing">
            <p>
              {online
                ? isHindi ? 'नेला वेब पर खोज रही है…' : 'Nella is searching the web…'
                : isHindi ? 'नेला सोच रही है…' : 'Nella is thinking…'}
            </p>
          </div>
        )}
      </div>

      <div className="nella-suggestions">
        {suggestions.map((text) => (
          <button key={text} type="button" onClick={() => void sendMessage(text)}>
            {text}
          </button>
        ))}
      </div>

      <form
        className="nella-input-bar"
        onSubmit={(event) => {
          event.preventDefault()
          void sendMessage(input)
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isHindi
              ? 'हिंदी या English में पूछें…'
              : 'Ask in English or Hindi…'
          }
          aria-label={isHindi ? 'नेला को संदेश लिखें' : 'Message Nella'}
        />
        {speechAvailable && (
          <button
            type="button"
            className={`nella-voice-btn${listening ? ' listening' : ''}`}
            onClick={handleVoice}
            title={isHindi ? 'बोलकर पूछें' : 'Speak'}
            aria-label={isHindi ? 'बोलकर पूछें' : 'Speak'}
          >
            🎤
          </button>
        )}
        <button type="submit" className="nella-send-btn" disabled={!input.trim() || busy}>
          ↑
        </button>
      </form>
    </section>
  )
}
