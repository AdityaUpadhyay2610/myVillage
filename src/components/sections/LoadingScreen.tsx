import type { Language } from '../../data'

export default function LoadingScreen({ language }: { language: Language }) {
  return (
    <div className="loading-screen" role="status">
      <span className="loading-mark">B</span>
      <span>{language === 'hi' ? 'गाँव तैयार हो रहा है…' : 'Preparing the village…'}</span>
      <span className="loading-track"><i /></span>
    </div>
  )
}
