import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import optimizeLocales from '@react-aria/optimize-locales-plugin'

// PWA: 설치만 지원한다(오프라인 기능 없음). 앱 셸만 precache하고 /api/* 는 캐시하지 않는다.
// 새 버전은 앱 안의 알림(UpdatePrompt)으로 사용자가 새로 고친다.
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
  manifest: {
    name: 'Salad Bowl',
    short_name: 'Salad Bowl',
    description: '뱅크샐러드 가계부를 가족·친구와 함께 봐요.',
    lang: 'ko',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f4f4f0',
    theme_color: '#2f6b4f',
    icons: [
      { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
    // 글꼴은 쓰는 글자 조각만 브라우저가 필요할 때 받는다. woff2는 위 확장자에 없고, 글꼴 CSS는 여기서 뺀다.
    // 404.html은 서버가 없는 /assets 주소에 쓰는 본문이라 앱 셸이 아니다.
    globIgnores: ['**/pretendardvariable-*', '**/404.html'],
    // 설치 중 받은 내용이 빌드 결과와 다르면(예: CSS 주소에 index.html이 200으로 옴) 설치를 실패시켜 이전 버전을 유지한다.
    // workbox는 상태 코드만 보고 저장하고, 이름에 해시가 있는 파일은 다시 받지 않아 잘못된 내용이 계속 남는다.
    manifestTransforms: [
      async (entries) => ({
        manifest: await Promise.all(entries.map(async (entry) => ({
          ...entry,
          integrity: `sha256-${createHash('sha256').update(await readFile(new URL(`./dist/${entry.url}`, import.meta.url))).digest('base64')}`,
        }))),
      }),
    ],
    // 기본 이름(workbox)의 캐시에는 잘못된 내용이 남은 기기가 있다. 새 이름의 캐시에 모두 다시 받고, 이전 캐시는 켜질 때 지운다.
    cacheId: 'salad-bowl',
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api(\/|$)/],
    runtimeCaching: [],
  },
})

// 로컬 개발: 브라우저는 /api/* 를 호출하고, dev server가 API(8080)로 접두어를 떼고 전달한다.
// 배포(Cloudflare Pages Functions)도 같은 규칙이라 쿠키 Path(/api/auth)가 두 환경에서 같다.
export default defineConfig({
  // 테스트에서는 서비스 워커를 만들 필요가 없다.
  // React Aria는 30여 개 언어의 문구를 함께 싣는다. 앱은 한국어만 쓰므로(main.tsx의 I18nProvider) 나머지는 뺀다.
  plugins: process.env.VITEST ? [react()] : [react(), pwa, { ...optimizeLocales.vite({ locales: ['ko-KR'] }), enforce: 'pre' }],
  // 번들에 포함된 의존성의 Apache-2.0/MIT 라이선스 고지 의무를 지킨다.
  build: {
    license: { fileName: 'third-party-licenses.md' },
    // ECharts와 그리기 엔진 zrender는 대시보드만 쓰는 큰 덩어리라 각각 떼어 둔다(합치면 500 kB 경고를 넘는다).
    // 대시보드 코드만 바뀔 때 이 청크들의 캐시가 유지된다.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'zrender', test: /node_modules[\\/]zrender[\\/]/ }, { name: 'echarts', test: /node_modules[\\/]echarts[\\/]/ }],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // 검증 스킬(.claude/skills/verify)은 개발 인스턴스와 겹치지 않게 다른 API 포트를 쓴다.
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/test/pwaRegisterStub.ts', import.meta.url)) },
  },
})
