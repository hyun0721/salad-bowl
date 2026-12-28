import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nProvider } from 'react-aria-components'
import './styles/tokens.css'
import './styles/base.css'
import App from './App'
import { applyTheme, readTheme } from './common/theme'

applyTheme(readTheme())

// 글꼴 CSS(약 55 kB)는 따로 떼어 PWA precache에 넣지 않는다(vite.config.ts의 globIgnores). 받지 못하면 시스템 글꼴로 보인다.
import('pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css').catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* React Aria 컴포넌트의 기본 문구와 날짜·숫자 형식을 브라우저 언어와 상관없이 한국어로 맞춘다. */}
    <I18nProvider locale="ko-KR">
      <App />
    </I18nProvider>
  </StrictMode>,
)
