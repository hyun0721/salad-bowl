import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('keeps the PWA sampling surface empty and outside the React application', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  const document = new DOMParser().parseFromString(html, 'text/html')
  const surfaces = document.querySelectorAll('.pwa-status-bar-surface')
  expect(surfaces).toHaveLength(1)
  const surface = surfaces[0]
  expect(surface.parentElement).toBe(document.body)
  expect(surface.childNodes).toHaveLength(0)
  expect(surface.getAttribute('aria-hidden')).toBe('true')
  expect(surface.hasAttribute('tabindex')).toBe(false)
  // 창이 열릴 때 React Aria가 띠를 inert로 만들지 않게 한다.
  expect(surface.hasAttribute('data-react-aria-top-layer')).toBe(true)
  expect(document.querySelector('#root')?.contains(surface)).toBe(false)
})

// 이 meta가 있으면 iOS가 화면을 상태바 뒤까지 그리고 위 띠를 무시해 상단 흐림이 남는다(docs/ios-pwa-appearance.md).
it('does not set the iOS status bar style, which would keep the top blur', () => {
  expect(readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')).not.toContain('apple-mobile-web-app-status-bar-style')
})

it('keeps the strip that iOS samples fixed, taller than 10px and above every other layer', () => {
  const strip = readFileSync('src/styles/base.css', 'utf8').match(/\.pwa-status-bar-surface \{\s*display: block;[^}]*\}/)?.[0] ?? ''
  for (const rule of ['position: fixed;', 'inset: 0 0 auto;', 'height: 11px;', 'z-index: 41;', 'background: var(--status-bar);']) expect(strip).toContain(rule)
})

it('starts at a fixed touch scale without removing safe-area support', () => {
  const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
  const document = new DOMParser().parseFromString(html, 'text/html')
  const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? ''
  for (const setting of ['width=device-width', 'initial-scale=1.0', 'minimum-scale=1.0', 'maximum-scale=1.0', 'user-scalable=no', 'viewport-fit=cover']) {
    expect(viewport).toContain(setting)
  }
})

it('adds the top safe area to the document flow only once, on body', () => {
  const owners = globSync('src/**/*.css').flatMap((path) => {
    const css = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
      .filter(([, , body]) => /(?:padding|margin)[\w-]*:[^;]*safe-area-inset-top/.test(body))
      .map(([, selector]) => selector.trim())
  })
  // .fullSheet는 화면에 고정된 창 안이라 body 여백을 받지 않는다.
  expect(owners.sort()).toEqual(['.fullSheet', 'body'])
})

it('subtracts the body safe-area padding from viewport-height shells', () => {
  const css = readFileSync('src/app/AppLayout.module.css', 'utf8')
  const heights = css.match(/height: [^;]*100d?vh[^;]*;/g) ?? []
  expect(heights).toHaveLength(4)
  for (const height of heights) expect(height).toContain('- env(safe-area-inset-top, 0px)')
})

it('fills the screen and matches the header behind the iOS status bar', () => {
  expect(readFileSync('src/styles/base.css', 'utf8')).toMatch(/@media \(display-mode: standalone\) \{\s*html \{ min-height: min\(100lvh, calc\(100% \+ env\(safe-area-inset-top, 0px\)\)\); \}/)
  expect(readFileSync('src/styles/tokens.css', 'utf8').match(/--status-bar:[^;]*;/g)).toEqual(['--status-bar: var(--surface-header);'])
})
