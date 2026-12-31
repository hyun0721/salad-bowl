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
  server.use(http[method](`*/api/plan-items${path}`, async ({ request }) => {
    bodies.push(await request.json())
    serveAnalysis(analysisView(), view(next))
    return HttpResponse.json(next.find((item) => path.startsWith(`/${item.id}`)) ?? next.at(-1))
  }))
  return bodies
}

/** 연도 기록은 withRecord의 해에만 있고, 계획은 예정한 해의 조회에만 나온다. 요청한 주소를 모은다. */
function servePlans(items: PlanItem[], withRecord = [2026, 2027]) {
  const reads: string[] = []
  server.use(
    http.get('*/api/plan-items', ({ request }) => {
      const year = Number(new URL(request.url).searchParams.get('year'))
      reads.push(`plans ${year}`)
      return HttpResponse.json(items.filter((i) => i.plannedYear === year))
    }),
    http.get('*/api/tax/years/:year/analysis', ({ params }) => {
      reads.push(`analysis ${params.year}`)
      return withRecord.includes(Number(params.year)) ? HttpResponse.json(analysisView({ taxYear: Number(params.year) }))
        : HttpResponse.json({ code: 'NOT_FOUND', message: 'x' }, { status: 404 })
    }),
  )
  return reads
}

async function openEdit(user: ReturnType<typeof renderTaxPlan>['user']) {
  await user.click(await screen.findByRole('button', { name: /^세탁기 교체.*수정$/ }))
  return within(await screen.findByRole('dialog', { name: '지출계획 수정' }))
}

async function pickNextYear(user: ReturnType<typeof renderTaxPlan>['user'], option: string) {
  await user.click(screen.getByRole('button', { name: /예정한 달/ }))
  await user.click(await screen.findByRole('button', { name: '다음 해' }))
  await user.click(screen.getByRole('button', { name: option }))
}

async function pick(user: ReturnType<typeof renderTaxPlan>['user'], label: string, option: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(label) }))
  await user.click(await screen.findByRole(label === '예정한 달' ? 'button' : 'option', { name: option }))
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
    server.use(http.put('*/api/plan-items/1', () => HttpResponse.json({ code: 'CONFLICT', message: 'x' }, { status: 409 })))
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
    server.use(http.post('*/api/plan-items/2/complete', () => HttpResponse.json({ code: 'CONFLICT', message: 'x' }, { status: 409 })))
    const { user } = renderTaxPlan()

    await user.click(await screen.findByRole('button', { name: '여름휴가 지출 완료' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 곳에서 수정되거나 삭제됐어요.')
    await waitFor(() => expect([calls.plans, calls.analysis]).toEqual([2, 2]))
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
      paymentMethod: 'UNDECIDED', amount: 600_000, plannedYear: 2026, plannedMonth: 12,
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
      paymentMethod: 'CREDIT', amount: 1_200_000, plannedYear: 2026, plannedMonth: 8, rowVersion: 4,
    }]))
  })

  it('deletes a plan after confirming', async () => {
    serveAnalysis(analysisView(), view([planItem({ rowVersion: 6 })]))
    const urls: string[] = []
    server.use(http.delete('*/api/plan-items/1', ({ request }) => {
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

  it('lists, adds, edits and completes without a year record, with the salary hint below the list', async () => {
    servePlans([planItem()], [2027])
    const completes: unknown[] = []
    server.use(http.post('*/api/plan-items/1/complete', async ({ request }) => {
      completes.push(await request.json())
      servePlans([planItem({ completedOn: '2026-11-20' })], [2027])
      return HttpResponse.json(planItem({ completedOn: '2026-11-20' }))
    }))
    const { user } = renderTaxPlan()

    expect(await screen.findByRole('button', { name: '지출계획 추가' })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^세탁기 교체.*수정$/ })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '세탁기 교체 지출 완료' }))
    await user.click(screen.getByRole('button', { name: '신용카드' }))
    expect(await screen.findByText('완료 1건 · 최근: 세탁기 교체')).toBeInTheDocument()
    expect(completes).toEqual([{ paymentMethod: 'CREDIT', rowVersion: 0 }])
    expect(screen.getByText('총급여를 입력하면 예상 공제액과 결제수단 추천을 볼 수 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '입력자료로 가기' })).toHaveAttribute('href', '/tax/inputs')
  })

  it('keeps the viewed year after saving to another year, and jumps there on request', async () => {
    servePlans([planItem()])
    const bodies: unknown[] = []
    const moved = planItem({ rowVersion: 1, plannedYear: 2027, plannedMonth: 3 })
    let reads: string[] = []
    server.use(http.put('*/api/plan-items/1', async ({ request }) => {
      bodies.push(await request.json())
      reads = servePlans([moved])
      return HttpResponse.json(moved)
    }))
    const { user } = renderTaxPlan()
    // 다음 해를 먼저 봐서 두 해의 목록이 모두 캐시에 있다.
    await user.click(await screen.findByRole('button', { name: '다음 연도' }))
    await screen.findByText('남은 계획이 없어요.')
    await user.click(screen.getByRole('button', { name: '이전 연도' }))

    const dialog = await openEdit(user)
    await pickNextYear(user, '2027년 3월')
    await user.click(dialog.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bodies).toEqual([expect.objectContaining({ plannedYear: 2027, plannedMonth: 3, rowVersion: 0 })])
    expect(reads).toEqual(expect.arrayContaining(['plans 2026', 'plans 2027', 'analysis 2026']))
    expect(screen.getByText('2027년 3월 계획으로 저장했어요.').closest('[role="status"]')).not.toBeNull()
    await waitFor(() => expect(screen.getByRole('heading', { name: '남은 계획 0건' })).toHaveFocus())

    await user.click(screen.getByRole('button', { name: '2027년 보기' }))
    expect(await screen.findByRole('region', { name: '3월' })).toHaveTextContent('세탁기 교체')
    expect(screen.queryByText(/계획으로 저장했어요/)).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { name: '남은 계획 1건' })).toHaveFocus())
    await user.click(screen.getByRole('button', { name: '이전 연도' }))
    await screen.findByRole('heading', { name: '남은 계획 0건' })
    expect(screen.queryByText(/계획으로 저장했어요/)).not.toBeInTheDocument()
  })

  it('drops the other-year notice after the next save', async () => {
    const other = planItem({ id: 2, description: '겨울 코트' })
    servePlans([planItem(), other])
    server.use(http.put('*/api/plan-items/:id', ({ params }) => {
      if (params.id === '2') return HttpResponse.json(other)
      servePlans([other])
      return HttpResponse.json(planItem({ plannedYear: 2027, plannedMonth: 1 }))
    }))
    const { user } = renderTaxPlan()
    await openEdit(user)
    await pickNextYear(user, '2027년 1월')
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('2027년 1월 계획으로 저장했어요.')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: /^겨울 코트.*수정$/ }))
    await user.click(await screen.findByRole('button', { name: '저장' }))
    await waitFor(() => expect(screen.queryByText(/계획으로 저장했어요/)).not.toBeInTheDocument())
  })

  it('drops the other-year notice after completing another plan', async () => {
    const other = planItem({ id: 2, description: '냉장고', paymentMethod: 'CREDIT' })
    servePlans([planItem(), other])
    server.use(
      http.put('*/api/plan-items/1', () => HttpResponse.json(planItem({ plannedYear: 2027, plannedMonth: 1 }))),
      http.post('*/api/plan-items/2/complete', () => HttpResponse.json({ ...other, completedOn: '2026-10-01' })),
    )
    const { user } = renderTaxPlan()
    const dialog = await openEdit(user)
    await pickNextYear(user, '2027년 1월')
    await user.click(await dialog.findByRole('button', { name: '저장' }))
    expect(await screen.findByText('2027년 1월 계획으로 저장했어요.')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: '냉장고 지출 완료' }))
    await waitFor(() => expect(screen.queryByText(/계획으로 저장했어요/)).not.toBeInTheDocument())
  })

  it('saves transit as general from 2027, says so first, and restores it for 2026', async () => {
    servePlans([planItem({ deductionCategory: 'TRANSIT' })])
    const bodies = onWrite('put', '/1', [planItem({ plannedYear: 2027, plannedMonth: 2 })])
    const { user } = renderTaxPlan()
    const dialog = await openEdit(user)
    const notice = '2027년부터는 대중교통 구분이 없어 일반으로 저장해요.'
    await user.click(dialog.getByRole('button', { name: '공제 구분 바꾸기' }))
    expect(screen.queryByText(notice)).not.toBeInTheDocument()

    await pickNextYear(user, '2027년 2월')
    expect(await dialog.findByRole('status')).toHaveTextContent(notice)
    expect(dialog.queryByRole('radio', { name: '대중교통' })).not.toBeInTheDocument()
    expect(dialog.getByRole('radio', { name: '일반' })).toBeChecked()

    await user.click(dialog.getByRole('button', { name: /예정한 달/ }))
    await user.click(await screen.findByRole('button', { name: '이전 해' }))
    await user.click(screen.getByRole('button', { name: '2026년 12월' }))
    expect(await dialog.findByRole('radio', { name: '대중교통' })).toBeChecked()
    expect(screen.queryByText(notice)).not.toBeInTheDocument()

    await pickNextYear(user, '2027년 2월')
    await user.click(await dialog.findByRole('button', { name: '저장' }))
    await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ deductionCategory: 'GENERAL', plannedYear: 2027, plannedMonth: 2 })]))
  })

  it.each([
    ['다음 달', '2026-11-20T03:00:00Z', null, '2026년 12월'],
    ['12월에는 12월', '2026-12-20T03:00:00Z', null, '2026년 12월'],
    ['자정이 지나 새해가 되면 새해의 다음 달', '2026-12-31T15:00:00Z', null, '2027년 2월'],
    ['지난해를 보면 올해 규칙', '2026-11-20T03:00:00Z', '이전 연도', '2026년 12월'],
  ])('starts a new plan at the right month: %s', async (_name, now, move, expected) => {
    vi.setSystemTime(new Date(now))
    servePlans([])
    const { user } = renderTaxPlan()
    if (move) await user.click(await screen.findByRole('button', { name: move }))
    await user.click(await screen.findByRole('button', { name: '지출계획 추가' }))
    expect(await screen.findByRole('button', { name: `예정한 달 ${expected}` })).toBeInTheDocument()
  })

  it('closes only the month picker on Escape', async () => {
    servePlans([planItem()])
    const { user } = renderTaxPlan()
    const dialog = await openEdit(user)
    await user.click(dialog.getByRole('button', { name: /예정한 달/ }))
    await screen.findByRole('dialog', { name: '예정한 달' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '예정한 달' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: '지출계획 수정' })).toBeInTheDocument()
  })

  it('shows the server reason when the chosen year is full', async () => {
    servePlans([planItem()])
    server.use(http.put('*/api/plan-items/1', () => HttpResponse.json(
      { code: 'VALIDATION_FAILED', message: 'planItems: 한 해에 100건까지만 저장할 수 있어요' }, { status: 400 })))
    const { user } = renderTaxPlan()
    const dialog = await openEdit(user)
    await pickNextYear(user, '2027년 1월')
    await user.click(dialog.getByRole('button', { name: '저장' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('한 해에 100건까지만 저장할 수 있어요. 입력한 값은 그대로 있어요.')
  })

  it('fails on an old server without falling back to the old path', async () => {
    const old = vi.fn(() => HttpResponse.json(view([])))
    const gone = () => HttpResponse.json({ code: 'NOT_FOUND', message: 'x' }, { status: 404 })
    servePlans([planItem()])
    server.use(http.put('*/api/plan-items/1', gone), http.all('*/api/tax/years/:year/plan-items*', old), http.all('*/api/tax/years/:year/plan-items/*', old))
    const { user } = renderTaxPlan()
    const dialog = await openEdit(user)
    await user.click(dialog.getByRole('button', { name: '저장' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('저장하지 않았어요.')

    server.use(http.get('*/api/plan-items', gone))
    await user.click(dialog.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('지출계획을 불러오지 못했어요.')).toBeInTheDocument()
    expect(old).not.toHaveBeenCalled()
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
