import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../../test/server'
import { analysisView, planItem, readyYearView, renderTaxPlan, samplePlanItems, serveAnalysis, taxToday } from '../../test/taxFixtures'
import type { PlanItem } from '../taxApi'

beforeEach(() => {
  try { localStorage.clear() } catch { /* storage may be unavailable */ }
  vi.useFakeTimers({ toFake: ['Date'], now: taxToday })
  server.use(http.get('*/api/me/categories', () => HttpResponse.json([
    { type: 'EXPENSE', major: '생활', count: 3, minors: [{ minor: '가구/가전', count: 3 }] },
    { type: 'EXPENSE', major: '문화/여가', count: 2, minors: [{ minor: '공연', count: 2 }] },
    { type: 'EXPENSE', major: '보험', count: 1, minors: [] },
    { type: 'EXPENSE', major: '주거/통신', count: 2, minors: [{ minor: '관리비', count: 1 }, { minor: '가구', count: 1 }] },
    { type: 'INCOME', major: '급여', count: 1, minors: [] },
  ])))
})
afterEach(() => { vi.useRealTimers() })

const view = (planItems: PlanItem[]) => readyYearView({ planItems })

/** 쓰기 요청을 모으고, 뒤이은 조회가 새 목록을 돌려주게 한다. */
function onWrite(method: 'post' | 'put', path: string, next: PlanItem[]) {
  const bodies: unknown[] = []
  server.use(http[method](`*/api/tax/years/2026/plan-items${path}`, async ({ request }) => {
    bodies.push(await request.json())
    serveAnalysis(analysisView(), view(next))
    return HttpResponse.json(view(next))
  }))
  return bodies
}

async function pick(user: ReturnType<typeof renderTaxPlan>['user'], label: string, option: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(label) }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('TaxPlanPage', () => {
  it('lists the remaining plans by month and sets apart the ones whose month has passed', async () => {
    serveAnalysis(analysisView({ overduePlanItemIds: [2] }))
    renderTaxPlan()

    expect(await screen.findByRole('region', { name: '남은 계획 2건' })).toHaveTextContent('₩ 1,400,000')
    const overdue = screen.getByRole('region', { name: '확인이 필요해요' })
    expect(overdue).toHaveTextContent('예상에서 뺐어요')
    expect(within(overdue).getByRole('listitem')).toHaveTextContent('여름휴가여행/숙박 › 숙박 · 신용카드₩ 600,000')
    expect(screen.queryByRole('region', { name: '8월' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '9월' })).toHaveTextContent('식비식비 · 미정')
    expect(screen.getByRole('region', { name: '11월' })).toHaveTextContent('세탁기 교체')
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
  })

  it('asks how it was paid before completing undecided general spending, and can undo it', async () => {
    serveAnalysis(analysisView())
    const done = planItem({ rowVersion: 1, paymentMethod: 'CREDIT', completedOn: '2026-11-20' })
    const older = planItem({ id: 9, description: '예전 계획', completedOn: '2026-11-30' })
    const completes = onWrite('post', '/1/complete', [older, done])
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '세탁기 교체 지출 완료' }))
    const ask = screen.getByRole('group', { name: '세탁기 교체 결제수단' })
    expect(ask).toHaveTextContent('무엇으로 결제했나요?')
    expect(completes).toEqual([])
    await user.click(within(ask).getByRole('button', { name: '신용카드' }))

    // 완료한 날이 더 늦은 항목이 있어도 방금 체크한 것을 최근으로 본다.
    expect(await screen.findByText('완료 2건 · 최근: 세탁기 교체')).toBeInTheDocument()
    expect(completes).toEqual([{ paymentMethod: 'CREDIT', rowVersion: 0 }])
    expect(screen.getByText('남은 계획이 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '남은 계획 0건' })).toHaveFocus()

    const reopens = onWrite('post', '/1/reopen', [older, planItem({ rowVersion: 2 })])
    await user.click(screen.getByRole('button', { name: '세탁기 교체 완료 되돌리기' }))
    expect(await screen.findByRole('region', { name: '남은 계획 1건' })).toBeInTheDocument()
    expect(reopens).toEqual([{ rowVersion: 1 }])
  })

  it('completes at once when the method is decided or does not matter', async () => {
    serveAnalysis(analysisView())
    const completes = onWrite('post', '/3/complete', samplePlanItems)
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '식비 지출 완료' }))
    await waitFor(() => expect(completes).toEqual([{ rowVersion: 0 }]))
  })

  it('also asks for culture spending when the law counts it by its method', async () => {
    serveAnalysis(analysisView({ deduction: { ...analysisView().deduction!, cultureByMethod: true } }), view([planItem({ deductionCategory: 'CULTURE' })]))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '세탁기 교체 지출 완료' }))
    expect(screen.getByRole('group', { name: '세탁기 교체 결제수단' })).toBeInTheDocument()
  })

  it('asks for culture spending while nothing can be calculated yet', async () => {
    serveAnalysis(analysisView({ status: 'INCOMPLETE', deduction: null, lawRates: null, guide: null, forecast: null }), view([planItem({ deductionCategory: 'CULTURE' })]))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '세탁기 교체 지출 완료' }))
    expect(screen.getByRole('group', { name: '세탁기 교체 결제수단' })).toBeInTheDocument()
  })

  it('moves focus to the title when a plan moves to another month', async () => {
    serveAnalysis(analysisView(), view([planItem()]))
    onWrite('put', '/1', [planItem({ rowVersion: 1, plannedMonth: 12 })])
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: /^세탁기 교체.*수정$/ }))
    await screen.findByRole('dialog', { name: '지출계획 수정' })
    await pick(user, '예정한 달', '2026년 12월')
    await user.click(screen.getByRole('button', { name: '저장' }))

    expect(await screen.findByRole('region', { name: '12월' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { name: '남은 계획 1건' })).toHaveFocus())
  })

  it('reloads both the list and the overdue marks after a save conflict', async () => {
    serveAnalysis(analysisView({ overduePlanItemIds: [1] }), view([planItem()]))
    server.use(http.put('*/api/tax/years/2026/plan-items/1', () => HttpResponse.json({ code: 'CONFLICT', message: 'x' }, { status: 409 })))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: /^세탁기 교체.*수정$/ }))
    await screen.findByRole('dialog', { name: '지출계획 수정' })
    await user.click(screen.getByRole('button', { name: '저장' }))
    const reload = await screen.findByRole('button', { name: '다시 불러오기' })
    serveAnalysis(analysisView(), view([planItem({ rowVersion: 1, plannedMonth: 12 })]))
    await user.click(reload)

    expect(await screen.findByRole('region', { name: '12월' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '확인이 필요해요' })).not.toBeInTheDocument()
  })

  it('reloads and explains when the plan was changed elsewhere', async () => {
    const calls = serveAnalysis(analysisView())
    server.use(http.post('*/api/tax/years/2026/plan-items/2/complete', () => HttpResponse.json({ code: 'CONFLICT', message: 'x' }, { status: 409 })))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '여름휴가 지출 완료' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 곳에서 수정되거나 삭제됐어요.')
    await waitFor(() => expect(calls.year).toBe(2))
  })

  it('adds a plan with the suggested deduction category', async () => {
    serveAnalysis(analysisView(), view([]))
    const bodies = onWrite('post', '', [planItem()])
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '지출계획 추가' }))
    const dialog = within(await screen.findByRole('dialog', { name: '지출계획 추가' }))
    // 다음 달이 기본값이다.
    expect(dialog.getByRole('button', { name: /예정한 달/ })).toHaveTextContent('2026년 12월')
    await waitFor(() => expect(dialog.getByRole('button', { name: /대분류/ })).toBeEnabled())
    await user.click(dialog.getByRole('button', { name: /대분류/ }))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['생활', '문화/여가', '보험', '주거/통신'])
    await user.click(screen.getByRole('option', { name: '문화/여가' }))
    expect(dialog.getByText(/^공제 구분:/)).toHaveTextContent('공제 구분: 문화체육 (분류에 맞춘 제안)')
    await user.click(dialog.getByRole('button', { name: '공제 구분 바꾸기' }))
    expect(dialog.getByRole('radio', { name: '문화체육' })).toHaveFocus()
    expect(dialog.getByRole('radio', { name: '대중교통' })).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: '50만원 더하기' }))
    await user.click(dialog.getByRole('button', { name: '10만원 더하기' }))
    await user.type(dialog.getByLabelText('내용 (선택)'), ' 연말 공연 ')
    await user.click(dialog.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bodies).toEqual([{
      categoryMajor: '문화/여가', categoryMinor: null, description: '연말 공연', deductionCategory: 'CULTURE',
      paymentMethod: 'UNDECIDED', amount: 600_000, plannedMonth: 12,
    }])
  })

  it('blocks categories the law leaves out, with the reason', async () => {
    serveAnalysis(analysisView())
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '지출계획 추가' }))
    const dialog = within(await screen.findByRole('dialog', { name: '지출계획 추가' }))
    await waitFor(() => expect(dialog.getByRole('button', { name: /대분류/ })).toBeEnabled())
    await pick(user, '대분류', '보험')
    expect(dialog.getByRole('alert')).toHaveTextContent('보험료는 공제 대상이 아니에요.')
    expect(dialog.getByRole('button', { name: '추가' })).toBeDisabled()
    await pick(user, '대분류', '주거/통신')
    expect(dialog.getByRole('button', { name: '추가' })).toBeEnabled()
    await pick(user, '소분류', '관리비')
    expect(dialog.getByRole('alert')).toHaveTextContent('공과금·관리비·인터넷 요금은 공제 대상이 아니에요.')
  })

  it('edits a plan keeping its past month and a category that is not in the list', async () => {
    const moved = planItem({ categoryMajor: '미분류', categoryMinor: null, description: '기존 계획', plannedMonth: 8, rowVersion: 4 })
    serveAnalysis(analysisView(), view([moved]))
    const bodies = onWrite('put', '/1', [moved])
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: /^기존 계획.*수정$/ }))
    const dialog = within(await screen.findByRole('dialog', { name: '지출계획 수정' }))
    expect(dialog.getByRole('button', { name: /대분류/ })).toHaveTextContent('미분류')
    expect(dialog.getByRole('button', { name: /예정한 달/ })).toHaveTextContent('2026년 8월')
    await user.click(dialog.getByRole('radio', { name: '신용카드' }))
    await user.click(dialog.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(bodies).toEqual([{
      categoryMajor: '미분류', categoryMinor: null, description: '기존 계획', deductionCategory: 'GENERAL',
      paymentMethod: 'CREDIT', amount: 1_200_000, plannedMonth: 8, rowVersion: 4,
    }]))
  })

  it('deletes a plan after confirming', async () => {
    serveAnalysis(analysisView(), view([planItem({ rowVersion: 6 })]))
    const urls: string[] = []
    server.use(http.delete('*/api/tax/years/2026/plan-items/1', ({ request }) => {
      urls.push(new URL(request.url).search)
      serveAnalysis(analysisView({ forecast: null }), view([]))
      return new HttpResponse(null, { status: 204 })
    }))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: /^세탁기 교체.*수정$/ }))
    await user.click(within(await screen.findByRole('dialog', { name: '지출계획 수정' })).getByRole('button', { name: '삭제' }))
    await user.click(within(await screen.findByRole('dialog', { name: '지출계획을 삭제할까요?' })).getByRole('button', { name: '삭제' }))

    expect(await screen.findByText('남은 계획이 없어요.')).toBeInTheDocument()
    expect(urls).toEqual(['?rowVersion=6'])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('heading', { name: '남은 계획 0건' })).toHaveFocus())
  })

  it('does not let next year be checked off and has no transit category there', async () => {
    serveAnalysis(analysisView({ taxYear: 2027 }), readyYearView({ taxYear: 2027 }))
    const { user } = renderTaxPlan()
    await user.click(await screen.findByRole('button', { name: '다음 연도' }))

    expect(await screen.findByText('완료 체크는 2027년이 되면 할 수 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '여름휴가 지출 완료' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '지출계획 추가' }))
    const dialog = within(await screen.findByRole('dialog', { name: '지출계획 추가' }))
    expect(dialog.getByRole('button', { name: /예정한 달/ })).toHaveTextContent('2027년 1월')
    await user.click(dialog.getByRole('button', { name: '공제 구분 바꾸기' }))
    expect(dialog.queryByRole('radio', { name: '대중교통' })).not.toBeInTheDocument()
  })

  it('asks for the salary first when the year has no record', async () => {
    serveAnalysis(null)
    renderTaxPlan()

    expect(await screen.findByRole('heading', { name: '2026년 귀속 기록이 없어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
  })

  it('stops adding at the limit and hides amounts under the 지출 mask', async () => {
    localStorage.setItem('saladbowl.amountMask', JSON.stringify({ EXPENSE: true }))
    serveAnalysis(analysisView(), view(Array.from({ length: 100 }, (_, i) => planItem({ id: i + 1 }))))
    renderTaxPlan()

    expect(await screen.findByRole('button', { name: '지출계획 추가' })).toBeDisabled()
    expect(screen.getByText(/100건까지 적을 수 있어요/)).toBeInTheDocument()
    expect(screen.queryByText(/1,200,000/)).not.toBeInTheDocument()
  })
})
