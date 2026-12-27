import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../test/server'
import { renderPage, testMe } from '../test/renderPage'
import TransactionPanel from './TransactionPanel'
import type { TransactionView } from './transactionsApi'

const mine: TransactionView = {
  id: 7, ownerId: testMe.userId, ownerNickname: '나', occurredAt: '2026-10-05T12:30:00', type: 'EXPENSE',
  categoryMajor: '식비', categoryMinor: '점심', description: '김밥', amount: -4000, currency: 'KRW',
  paymentMethod: '현금', memo: null, hidden: false, source: 'IMPORT', edited: false, editable: true,
}

function auditsHandler(rows: unknown[] = []) {
  server.use(http.get('*/api/transactions/:id/audits', () => HttpResponse.json(rows)))
}

describe('TransactionPanel', () => {
  beforeEach(() => {
    server.use(http.get('*/api/me/categories', () => HttpResponse.json([])))
  })

  it('requires a minor after changing major and sends only changed fields', async () => {
    server.use(http.get('*/api/me/categories', () => HttpResponse.json([{ type: 'EXPENSE', major: '외식', count: 1, minors: [{ minor: '저녁', count: 1 }] }])))
    auditsHandler()
    let body: unknown
    server.use(http.patch('*/api/transactions/7', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ ...mine, categoryMajor: '외식', categoryMinor: '저녁', edited: true })
    }))
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /대분류/ }))
    await user.click(await screen.findByRole('option', { name: '외식' }))
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /소분류/ })).toHaveTextContent('선택')
    await user.click(screen.getByRole('button', { name: /소분류/ }))
    expect(screen.queryByRole('option', { name: '원래 값' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '소분류 없음' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: '저녁' }))
    await user.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
    expect(body).toEqual({ categoryMajor: '외식', categoryMinor: '저녁' })
  })

  it('keeps current categories absent from candidates and omits major reset for unedited rows', async () => {
    auditsHandler()
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)
    expect(await screen.findByRole('button', { name: /대분류/ })).toHaveTextContent('식비')
    expect(screen.getByRole('button', { name: /소분류/ })).toHaveTextContent('점심')
    await user.click(screen.getByRole('button', { name: /대분류/ }))
    expect(screen.getByRole('option', { name: '식비' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('option', { name: '원래 값' })).not.toBeInTheDocument()
  })

  it.each(['점심', ''])('offers the empty minor again after returning to the current major (%s)', async (categoryMinor) => {
    auditsHandler()
    server.use(http.get('*/api/me/categories', () => HttpResponse.json([
      { type: 'EXPENSE', major: '외식', count: 1, minors: [{ minor: '저녁', count: 1 }] },
    ])))
    const { user } = renderPage(<TransactionPanel tx={{ ...mine, categoryMinor }} onDeleted={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: /대분류/ }))
    await user.click(await screen.findByRole('option', { name: '외식' }))
    await user.click(screen.getByRole('button', { name: /소분류/ }))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['저녁'])
    await user.click(screen.getByRole('option', { name: '저녁' }))
    await user.click(screen.getByRole('button', { name: /대분류/ }))
    await user.click(screen.getByRole('option', { name: '식비' }))
    await user.click(screen.getByRole('button', { name: /소분류/ }))
    await user.click(screen.getByRole('option', { name: categoryMinor ? '원래 값' : '소분류 없음' }))
    expect(screen.getByRole('button', { name: '저장' })).toBeEnabled()
  })

  it('disables an empty minor list and explains why saving is blocked', async () => {
    auditsHandler()
    const patch = vi.fn(() => HttpResponse.json(mine))
    server.use(http.get('*/api/me/categories', () => HttpResponse.json([
      { type: 'EXPENSE', major: '외식', count: 1, minors: [] },
    ])), http.patch('*/api/transactions/7', patch))
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: /대분류/ }))
    await user.click(await screen.findByRole('option', { name: '외식' }))
    expect(screen.getByText('이 대분류에는 선택할 수 있는 소분류가 없어요.')).toHaveClass('muted')
    expect(screen.getByRole('button', { name: /소분류/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled()
    fireEvent.submit(screen.getByRole('button', { name: '저장' }).closest('form')!)
    expect(patch).not.toHaveBeenCalled()
  })

  it('keeps focus on the save button and ignores repeated saves while saving', async () => {
    auditsHandler()
    let requests = 0
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    server.use(http.patch('*/api/transactions/7', async () => {
      requests += 1
      await pending
      return HttpResponse.json({ ...mine, memo: '메모' })
    }))
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)
    await user.type(await screen.findByLabelText('메모'), '메모')
    const save = screen.getByRole('button', { name: '저장' })
    await user.click(save)
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'))
    await user.keyboard('{Enter}')
    finish()
    expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'false'))
    expect(save).toHaveFocus()
    expect(requests).toBe(1)
  })

  it('calls onSaved after a successful update', async () => {
    auditsHandler()
    server.use(http.patch('*/api/transactions/7', () => HttpResponse.json({ ...mine, memo: '변경' })))
    const onSaved = vi.fn()
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} onSaved={onSaved} />)
    await user.type(await screen.findByLabelText('메모'), '변경')
    await user.click(screen.getByRole('button', { name: '저장' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  })

  it('changes the type and refreshes the dashboard summary', async () => {
    auditsHandler()
    let body: unknown
    server.use(http.patch('*/api/transactions/7', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ ...mine, type: 'TRANSFER', edited: true })
    }))
    const { client, user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)
    client.setQueryData(['summary', 1, '2026-10'], { stale: true })

    await user.click(await screen.findByRole('button', { name: /타입/ }))
    await user.click(await screen.findByRole('option', { name: '이체' }))
    await user.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByText('저장했어요.')).toBeInTheDocument()
    expect(body).toEqual({ type: 'TRANSFER' })
    expect(client.getQueryState(['summary', 1, '2026-10'])?.isInvalidated).toBe(true)
  })

  it('offers income only for a positive amount', async () => {
    auditsHandler()
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: /타입/ }))

    expect(await screen.findByRole('option', { name: '이체' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '수입' })).not.toBeInTheDocument()
  })

  it('clears an override by saving an empty field', async () => {
    auditsHandler()
    let body: unknown
    server.use(http.patch('*/api/transactions/7', async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(mine)
    }))
    const { user } = renderPage(<TransactionPanel tx={{ ...mine, memo: '내 메모', edited: true }} onDeleted={vi.fn()} />)

    await user.clear(await screen.findByLabelText('메모'))
    await user.click(screen.getByRole('button', { name: '저장' }))

    await screen.findByText('저장했어요.')
    expect(body).toEqual({ memo: '' })
  })

  it('lets only the owner hide, and only a manual one be deleted after confirming', async () => {
    auditsHandler()
    let deleted = false
    server.use(http.delete('*/api/transactions/7', () => {
      deleted = true
      return new HttpResponse(null, { status: 204 })
    }))
    const onDeleted = vi.fn()
    const { user } = renderPage(<TransactionPanel tx={{ ...mine, source: 'MANUAL' }} onDeleted={onDeleted} />)

    expect(await screen.findByLabelText('그룹 화면에서 숨기기 (본인만)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '삭제' }))
    expect(deleted).toBe(false)
    await user.click(screen.getByRole('button', { name: '삭제 확인' }))

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(deleted).toBe(true)
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: '거래 삭제' })).not.toBeInTheDocument())
  })

  it('hides owner-only controls for another member and shows read-only when not editable', async () => {
    auditsHandler()
    renderPage(<TransactionPanel tx={{ ...mine, ownerId: 2, ownerNickname: '멤버', editable: false }} onDeleted={vi.fn()} />)

    expect(await screen.findByText('다른 멤버의 거래는 볼 수만 있어요. 관리자만 수정할 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByLabelText('그룹 화면에서 숨기기 (본인만)')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument()
  })

  it('lists the audit trail', async () => {
    auditsHandler([
      { actorId: 2, actorNickname: '관리자', field: 'categoryMajor', before: null, after: '외식', changedAt: '2026-10-06T09:00:00+09:00' },
      { actorId: 1, actorNickname: '나', field: 'hidden', before: 'false', after: 'true', changedAt: '2026-10-07T10:00:00+09:00' },
      { actorId: 1, actorNickname: '나', field: 'type', before: null, after: 'EXPENSE', changedAt: '2026-10-08T10:00:00+09:00' },
    ])

    renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)

    const history = await screen.findByRole('region', { name: '수정 이력' })
    const items = await within(history).findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('관리자 · 대분류: (원본) → 외식')
    expect(items[1]).toHaveTextContent('나 · 숨김: 아니오 → 예')
    expect(items[2]).toHaveTextContent('나 · 타입: (원본) → 지출')
  })

  it('shows a readable error when delete is refused', async () => {
    auditsHandler()
    server.use(http.delete('*/api/transactions/7', () =>
      HttpResponse.json({ code: 'CANNOT_DELETE_IMPORTED', message: 'x' }, { status: 409 })))
    const { user } = renderPage(<TransactionPanel tx={{ ...mine, source: 'MANUAL' }} onDeleted={vi.fn()} />)

    await user.click(await screen.findByRole('button', { name: '삭제' }))
    await user.click(screen.getByRole('button', { name: '삭제 확인' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('엑셀로 가져온 거래는 삭제할 수 없어요.')
  })

  it('offers a retry when the audit trail fails to load', async () => {
    let fail = true
    server.use(http.get('*/api/transactions/:id/audits', () => fail
      ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'x' }, { status: 500 })
      : HttpResponse.json([
        { actorId: 1, actorNickname: '나', field: 'memo', before: null, after: '메모', changedAt: '2026-10-07T10:00:00+09:00' },
      ])))
    const { user } = renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('수정 이력을 불러오지 못했어요.')
    fail = false
    await user.click(screen.getByRole('button', { name: '수정 이력 다시 시도' }))

    const history = screen.getByRole('region', { name: '수정 이력' })
    expect(await within(history).findByRole('listitem')).toHaveTextContent('나 · 메모: (원본) → 메모')
  })

  it('shows the restored original value after clearing an override and saving', async () => {
    auditsHandler()
    let body: unknown
    server.use(http.patch('*/api/transactions/7', async ({ request }) => { body = await request.json(); return HttpResponse.json(mine) }))
    function RestoredPanel() {
      const [tx, setTx] = useState({ ...mine, categoryMajor: '외식', edited: true })
      return <TransactionPanel tx={tx} onDeleted={vi.fn()} onSaved={() => setTx(mine)} />
    }
    const { user } = renderPage(<RestoredPanel />)

    await user.click(await screen.findByRole('button', { name: /대분류/ }))
    await user.click(screen.getByRole('option', { name: '원래 값' }))
    expect(screen.getByRole('button', { name: /소분류/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '저장' }))

    await screen.findByText('저장했어요.')
    expect(screen.getByRole('button', { name: /대분류/ })).toHaveTextContent('식비')
    expect(screen.getByRole('button', { name: /소분류/ })).toHaveTextContent('점심')
    expect(body).toEqual({ categoryMajor: '', categoryMinor: '' })
  })

  it('shows audit times in Seoul time for UTC and offset timestamps', async () => {
    auditsHandler([
      { actorId: 1, actorNickname: '나', field: 'memo', before: null, after: 'a', changedAt: '2026-10-18T15:30:00Z' },
      { actorId: 1, actorNickname: '나', field: 'memo', before: 'a', after: 'b', changedAt: '2026-10-19T10:00:00+09:00' },
    ])

    renderPage(<TransactionPanel tx={mine} onDeleted={vi.fn()} />)

    const items = await within(await screen.findByRole('region', { name: '수정 이력' })).findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('10-19 00:30 · 나')
    expect(items[1]).toHaveTextContent('10-19 10:00 · 나')
  })

  it('leaves out an empty payment method from the meta line', async () => {
    auditsHandler()
    renderPage(<TransactionPanel tx={{ ...mine, paymentMethod: '' }} onDeleted={vi.fn()} />)

    expect(await screen.findByText('10-05 12:30 · 나 · 엑셀')).toBeInTheDocument()
  })
})
