import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { AmountMaskProvider } from '../common/AmountMask'
import { applyTheme } from '../common/theme'
import { server } from '../test/server'
import AmountSettings from './AmountSettings'

const FAILED = '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'
let steps: string[]

beforeEach(() => {
  steps = []
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, href: window.location.href, reload: () => { steps.push('reload') } } as Location)
})
afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'serviceWorker')
  applyTheme('system')
  localStorage.clear()
})

function serveSw(respond: () => Response | Promise<Response>) {
  server.use(http.get('*/sw.js', () => { steps.push('check'); return respond() }))
}
const script = () => new HttpResponse('self', { headers: { 'content-type': 'text/javascript; charset=utf-8' } })

function stubStorage({ unregister = async () => true, remove = async () => true } = {}) {
  const registration = (name: string) => ({ unregister: () => { steps.push(`unregister ${name}`); return unregister() } })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistrations: async () => [registration('a'), registration('b')] } })
  vi.stubGlobal('caches', { keys: async () => ['old', 'new'], delete: (name: string) => { steps.push(`delete ${name}`); return remove() } })
}

async function openSettings(narrow = true) {
  const user = userEvent.setup()
  render(<AmountMaskProvider><AmountSettings narrow={narrow} /></AmountMaskProvider>)
  await user.click(screen.getByRole('button', { name: '설정' }))
  return { user, dialog: within(screen.getByRole('dialog', { name: '설정' })) }
}

it.each([true, false])('switches the theme at once and stores it (narrow=%s)', async (narrow) => {
  const { user, dialog } = await openSettings(narrow)
  const modes = within(dialog.getByRole('radiogroup', { name: '화면 모드' }))
  expect(modes.getByRole('radio', { name: '시스템' })).toBeChecked()
  await user.click(modes.getByRole('radio', { name: '다크' }))
  expect(modes.getByRole('radio', { name: '다크' })).toBeChecked()
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  expect(localStorage.getItem('theme')).toBe('dark')
  await user.click(modes.getByRole('radio', { name: '시스템' }))
  expect(document.documentElement).not.toHaveAttribute('data-theme')
  expect(localStorage.getItem('theme')).toBeNull()
})

it('checks the server, drops the saved app files, then reloads once and keeps localStorage', async () => {
  localStorage.setItem('theme', 'dark')
  localStorage.setItem('saladbowl.selectedGroupId', '2')
  serveSw(async () => { await delay(50); return script() })
  stubStorage()
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  const pending = dialog.getByRole('button', { name: '받는 중' })
  expect(pending).toHaveAttribute('aria-disabled', 'true')
  expect(pending).toHaveFocus()
  await user.click(pending)
  await waitFor(() => expect(steps).toContain('reload'))
  expect(steps).toEqual(['check', 'unregister a', 'unregister b', 'delete old', 'delete new', 'reload'])
  expect(localStorage.getItem('theme')).toBe('dark')
  expect(localStorage.getItem('saladbowl.selectedGroupId')).toBe('2')
})

it.each([
  ['the network fails', () => HttpResponse.error()],
  ['the server returns an error', () => new HttpResponse(null, { status: 503, headers: { 'content-type': 'text/javascript' } })],
  ['another page comes back instead', () => HttpResponse.html('<!doctype html>')],
])('keeps the saved app files and explains when %s', async (_, respond) => {
  serveSw(respond)
  stubStorage()
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent(FAILED)
  expect(steps).toEqual(['check'])

  serveSw(script)
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toContain('reload'))
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
})

it('reloads without service worker and cache support', async () => {
  serveSw(script)
  expect('serviceWorker' in navigator).toBe(false)
  expect('caches' in window).toBe(false)
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toEqual(['check', 'reload']))
})

it('asks the server directly instead of a stored copy', async () => {
  const request = vi.spyOn(globalThis, 'fetch')
  serveSw(script)
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toEqual(['check', 'reload']))
  expect(request).toHaveBeenCalledWith(expect.stringMatching(/^\/sw\.js\?check=\d+$/), expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }))
})

it('does nothing when settings is closed before the server answers', async () => {
  let answer = () => {}
  serveSw(() => new Promise((resolve) => { answer = () => resolve(script()) }))
  stubStorage()
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toEqual(['check']))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  answer()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(steps).toEqual(['check'])
})

it('reloads even when the browser never finishes cleaning up', async () => {
  serveSw(script)
  stubStorage({ unregister: () => new Promise<boolean>(() => {}) })
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toContain('reload'), { timeout: 7_000 })
  expect(steps).toEqual(['check', 'unregister a', 'unregister b', 'reload'])
}, 10_000)

it('still reloads when cleaning up fails partway', async () => {
  serveSw(script)
  stubStorage({ unregister: () => Promise.reject(new Error('x')), remove: () => Promise.reject(new Error('x')) })
  const { user, dialog } = await openSettings()
  await user.click(dialog.getByRole('button', { name: '새로고침' }))
  await waitFor(() => expect(steps).toEqual(['check', 'unregister a', 'unregister b', 'delete old', 'delete new', 'reload']))
})
