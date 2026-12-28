import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CardList from './CardList'
import { readFileSync } from 'node:fs'

const cardCss = readFileSync('src/common/CardList.module.css', 'utf8')
// jsdom은 CSS 변수를 계산하지 않으므로 두 상태 토큰만 서로 다른 검증 색으로 치환한다.
const resolvedCardCss = cardCss.replaceAll('var(--surface-100)', '#eeeeee').replaceAll('var(--brand-tint)', '#aabbcc')

const items = [{ id: 1, name: '김밥' }, { id: 2, name: '월급' }]

describe('CardList', () => {
  it('presses a current row using only the background, without the standalone press scale', async () => {
    const user = userEvent.setup()
    render(<><style>{resolvedCardCss}</style><CardList label="목록" items={items} currentId={1} textValue={(i) => i.name} onAction={vi.fn()}>{(i) => i.name}</CardList></>)
    const row = screen.getByRole('row', { name: '김밥' })
    expect(cardCss).not.toMatch(/composes:\s*press/)
    await user.pointer({ target: row, keys: '[MouseLeft>]' })
    expect(row).toHaveAttribute('data-pressed')
    expect(getComputedStyle(row).backgroundColor).toBe('rgb(238, 238, 238)')
    expect(getComputedStyle(row).transform).not.toContain('scale')
    await user.pointer({ keys: '[/MouseLeft]' })
    expect(getComputedStyle(row).backgroundColor).toBe('rgb(170, 187, 204)')
  })
  it('updates the current card when currentId changes with the same items', () => {
    const props = {
      label: '거래 목록', items, textValue: (i: typeof items[number]) => i.name, onAction: vi.fn(),
      children: (i: typeof items[number]) => <span>{i.name}</span>,
    }
    const { rerender } = render(<CardList {...props} currentId={1} />)
    expect(screen.getByRole('row', { name: '김밥' })).toHaveClass('current')
    expect(screen.getByRole('row', { name: '월급' })).not.toHaveClass('current')

    rerender(<CardList {...props} currentId={2} />)
    expect(screen.getByRole('row', { name: '월급' })).toHaveClass('current')
    expect(screen.getByRole('row', { name: '김밥' })).not.toHaveClass('current')
  })

  it('lists cards and opens one by tap and by Enter', async () => {
    const onAction = vi.fn()
    const user = userEvent.setup()
    render(<CardList label="거래 목록" items={items} textValue={(i) => i.name} currentId={2} onAction={onAction}>{(i) => <span>{i.name}</span>}</CardList>)

    const list = screen.getByRole('grid', { name: '거래 목록' })
    expect(within(list).getAllByRole('row')).toHaveLength(2)
    expect(within(list).getByRole('row', { name: '월급' })).toHaveClass('current')

    await user.click(within(list).getByRole('row', { name: '김밥' }))
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onAction.mock.calls).toEqual([[1], [2]])
  })
})

it('measures each sticky header again when it resizes and disconnects on unmount', () => {
  let resize = () => {}
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback }
    observe() {}
    disconnect = disconnect
  })
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 36 } as DOMRect)
  const { unmount } = render(<CardList label="목록" items={items} groups={[{ id: 'day', header: '날짜', items }]} textValue={(i) => i.name}>{(i) => i.name}</CardList>)
  const section = screen.getByText('날짜').closest('.section')!
  expect(section).toHaveStyle({ '--group-header-height': '36px' })
  rect.mockReturnValue({ height: 60 } as DOMRect)
  act(() => resize())
  expect(section).toHaveStyle({ '--group-header-height': '60px' })
  unmount()
  expect(disconnect).toHaveBeenCalled()
  rect.mockRestore()
})
