import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BottomSheet from './BottomSheet'
import { mockResizeObserver } from '../test/mockResizeObserver'

function renderSheet() {
  const user = userEvent.setup()
  render(
    <BottomSheet title="계정" triggerLabel="계정" triggerIcon="user">
      {({ close }) => (
        <>
          <p>나</p>
          <button type="button" onClick={close}>완료</button>
        </>
      )}
    </BottomSheet>,
  )
  return user
}

describe('BottomSheet', () => {
  it('scrolls the focused input back into view on resize and disconnects on close', async () => {
    const { notify, disconnect } = mockResizeObserver()
    const user = userEvent.setup()
    render(
      <BottomSheet title="계정" triggerLabel="계정" triggerIcon="user">
        {() => <label>이름<input /></label>}
      </BottomSheet>,
    )
    await user.click(screen.getByRole('button', { name: '계정' }))
    const input = screen.getByLabelText('이름')
    const scrollIntoView = vi.fn()
    input.scrollIntoView = scrollIntoView
    await user.click(input)

    notify()
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })

    await user.click(screen.getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('keeps the title and close button outside the scrolling body', async () => {
    const user = renderSheet()
    await user.click(screen.getByRole('button', { name: '계정' }))
    const body = screen.getByRole('dialog').querySelector('.scrollBody')
    expect(body).toContainElement(screen.getByText('나'))
    expect(body).not.toContainElement(screen.getByRole('heading', { name: '계정' }))
    expect(body).not.toContainElement(screen.getByRole('button', { name: '닫기' }))
  })

  it('opens a titled dialog from an icon button and requests closing from its content', async () => {
    const user = renderSheet()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    const trigger = screen.getByRole('button', { name: '계정' })
    await user.click(trigger)

    const dialog = await screen.findByRole('dialog', { name: '계정' })
    expect(dialog).toHaveTextContent('나')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('closes with the header close button and restores focus', async () => {
    const user = renderSheet()
    const trigger = screen.getByRole('button', { name: '계정' })
    await user.click(trigger)

    const close = screen.getByRole('button', { name: '닫기' })
    expect(close).toHaveTextContent('')
    await user.click(close)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('requests closing with Escape', async () => {
    const user = renderSheet()
    const trigger = screen.getByRole('button', { name: '계정' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: '계정' })
    expect(dialog).toHaveTextContent('나')
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('closes when the backdrop outside the sheet is pressed', async () => {
    const user = renderSheet()
    const trigger = screen.getByRole('button', { name: '계정' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: '계정' })

    await user.click(dialog.parentElement!.parentElement!)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})
