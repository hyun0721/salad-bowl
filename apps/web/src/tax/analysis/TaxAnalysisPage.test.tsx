import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { server } from '../../test/server'
import { analysisView, readyYearView, renderTaxAnalysis, serveAnalysis } from '../../test/taxFixtures'

beforeEach(() => {
  try { localStorage.clear() } catch { /* storage may be unavailable */ }
})

const noInput = { status: 'NO_INPUT', asOfDateMin: null, asOfDateMax: null, guide: null } as const
const zeroDeduction = { ...analysisView().deduction!, total: 0, thresholdReached: false, basicUsed: 0, extraUsed: 0, amount: 0 }
const v2 = { id: 2, versionNo: 2, appliedAt: '2026-03-02T01:00:00Z', childTiersApply: true }

const fact = async (name: string) => (await screen.findByText(name)).nextElementSibling as HTMLElement

describe('TaxAnalysisPage — 단계 틀과 상태 알림', () => {
  it('starts at 현황 and switches to 추천', async () => {
    serveAnalysis(analysisView())
    const { user } = renderTaxAnalysis()

    const tabs = await screen.findByRole('tablist', { name: '분석 보기' })
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['현황', '추천'])
    expect(screen.getByRole('tabpanel', { name: '현황' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: '추천' }))
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    expect(screen.getByRole('tabpanel', { name: '추천' })).toBeInTheDocument()
  })

  it('shows only the data date and salary as facts under the personal-data note', async () => {
    serveAnalysis(analysisView())
    renderTaxAnalysis()

    expect(await fact('기준일')).toHaveTextContent('2026-06-30')
    expect(await fact('총급여')).toHaveTextContent('₩ 50,000,000')
    expect(screen.queryByText('세법')).not.toBeInTheDocument()
    expect(screen.queryByText(/적용일/)).not.toBeInTheDocument()
    expect(screen.getByText('개인 자료 · 그룹과 무관')).toBeInTheDocument()
    expect(screen.queryByText(/자료의 기준일이 서로 달라요/)).not.toBeInTheDocument()
    expect(screen.queryByText(/근로기간이/)).not.toBeInTheDocument()
    expect(screen.queryByText(/새 세법 버전이 적용됐어요/)).not.toBeInTheDocument()
  })

  it('marks an estimate with its reason and asks to check the work months', async () => {
    serveAnalysis(analysisView({ estimated: true, asOfDateMin: '2026-05-31', partialYear: true }), readyYearView({ workStartMonth: 4 }))
    const { user } = renderTaxAnalysis()

    expect(await fact('기준일')).toHaveTextContent('2026-05-31 ~ 2026-06-30')
    expect(screen.getByText(/자료의 기준일이 서로 달라요/))
      .toHaveTextContent('추정 자료의 기준일이 서로 달라요.')
    expect(screen.getByText(/근로기간이/))
      .toHaveTextContent('근로기간 확인 필요 근로기간이 4월~12월이에요. 이 기간에 쓴 금액만 입력했는지 확인하세요.')
    await user.click(screen.getByRole('button', { name: '근로기간 확인 도움말' }))
    expect(await screen.findByRole('dialog', { name: '근로기간 확인 도움말' })).toHaveTextContent('입력한 금액과 적은 계획을 그대로 계산해요.')
  })

  it('keeps the old result until the member asks to recalculate with the newer law', async () => {
    serveAnalysis(analysisView({ newerLawVersion: true }))
    let refreshed = 0
    server.use(http.post('*/api/tax/years/2026/law-version/refresh', () => {
      refreshed++
      serveAnalysis(analysisView({ law: v2, deduction: { ...analysisView().deduction!, amount: 1_600_000 } }), readyYearView({ lawVersion: v2 }))
      return HttpResponse.json(readyYearView({ lawVersion: v2 }))
    }))
    const { user } = renderTaxAnalysis()

    expect(await screen.findByText(/새 세법 버전이 적용됐어요/)).toHaveTextContent('지금 결과는 v1 기준이며, 누르기 전에는 그대로예요.')
    expect((await screen.findByText(/^현재 소득공제액/)).nextElementSibling).toHaveTextContent('₩ 1,475,000')
    expect(refreshed).toBe(0)
    await user.click(screen.getByRole('button', { name: '새 버전으로 다시 계산' }))

    await waitFor(async () => expect((await screen.findByText(/^현재 소득공제액/)).nextElementSibling).toHaveTextContent('₩ 1,600,000'))
    expect(refreshed).toBe(1)
    expect(screen.queryByText(/새 세법 버전이 적용됐어요/)).not.toBeInTheDocument()
  })

  it('starts a year without a record with the two places to fill in', async () => {
    serveAnalysis(null)
    renderTaxAnalysis()

    expect(await screen.findByRole('heading', { name: '2026년 소득공제를 시작해요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '입력자료 넣기' })).toHaveAttribute('href', '/tax/inputs')
    expect(screen.getByRole('link', { name: '지출계획 적기' })).toHaveAttribute('href', '/tax/plan')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByText(/세법은 준비 중/)).not.toBeInTheDocument()
  })

  it('shows the same start with a record but nothing to calculate, saying when the law is not ready', async () => {
    serveAnalysis(analysisView({ ...noInput, forecast: null, law: null, lawRates: null, deduction: null }), readyYearView({ planItems: [], hasInputs: false }))
    renderTaxAnalysis()

    expect(await screen.findByRole('heading', { name: '2026년 소득공제를 시작해요' })).toBeInTheDocument()
    expect(screen.getByText(/2026년 귀속 세법은 준비 중이에요/)).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('forecasts from the plans alone when there is no statement yet', async () => {
    serveAnalysis(analysisView({ ...noInput, deduction: zeroDeduction }), readyYearView({ hasInputs: false }))
    renderTaxAnalysis()

    const step = within(await screen.findByRole('tabpanel', { name: '현황' }))
    expect(step.getByText(/^현재 소득공제액/).nextElementSibling).toHaveTextContent('₩ 0')
    expect(step.getByText('계획 반영 예상').nextElementSibling).toHaveTextContent('₩ 2,150,000')
    expect(step.getByRole('link', { name: '입력자료 넣기' })).toBeInTheDocument()
    expect(step.queryByRole('heading', { name: '사용 비율' })).not.toBeInTheDocument()
  })

  it('shows a retry when the analysis fails to load', async () => {
    let fail = true
    serveAnalysis(analysisView())
    server.use(http.get('*/api/tax/years/:year/analysis', () => (fail
      ? HttpResponse.json({ code: 'X', message: 'x' }, { status: 500 })
      : HttpResponse.json(analysisView()))))
    const { user } = renderTaxAnalysis()

    expect(await screen.findByRole('alert')).toHaveTextContent('분석을 불러오지 못했어요.')
    fail = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('tablist', { name: '분석 보기' })).toBeInTheDocument()
  })
})
