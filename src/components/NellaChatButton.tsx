import type { Language } from '../data'

interface NellaChatButtonProps {
  language: Language
  isOpen: boolean
  onClick: () => void
}

export default function NellaChatButton({ language, isOpen, onClick }: NellaChatButtonProps) {
  const isHindi = language === 'hi'

  return (
    <button
      type="button"
      className={`nella-fab${isOpen ? ' is-open' : ''}`}
      onClick={onClick}
      aria-expanded={isOpen}
      aria-label={isHindi ? 'नेला चैट सहायक खोलें' : 'Open Nella chat assistant'}
    >
      <span className="nella-fab-avatar" aria-hidden="true">N</span>
      <span className="nella-fab-label">{isHindi ? 'नेला से पूछें' : 'Ask Nella'}</span>
    </button>
  )
}
