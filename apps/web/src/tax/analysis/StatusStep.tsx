import { useState } from 'react'
import { Link } from 'react-router'
import { useAmountFormatter, useAmountText } from '../../common/AmountMask'
import { formatWon } from '../../common/format'
import HelpButton from '../../common/HelpButton'
import ui from '../../common/ui.module.css'
import { CATEGORIES } from '../inputs/amounts'
import inputs from '../inputs/inputs.module.css'
import type { Deduction, LawRates, SpendingTotals, TaxAnalysisView } from '../taxApi'
import { achieved, asOfText, extraCategories, percent } from './format'
import PendingNotice from './PendingNotice'
import { Entry } from './StartCard'
import styles from './analysis.module.css'

/**
 * 현황(TAX-32~35, 43, 55, 71). 숫자는 서버 계산 결과이고, 비율만 화면이 그 값으로 나눈다(표시용).
 * 자료가 미완료이거나 세법이 없으면 숫자 대신 안내를 보인다(TAX-38).
 */
export default function StatusStep({ analysis: a }: { analysis: TaxAnalysisView }) {
  const { deduction: d, lawRates: rates, forecast } = a
  if (!d || !rates) return <PendingNotice analysis={a} />
  return (
    <>
      <Facts analysis={a} />
      <Achievement analysis={a} d={d} rates={rates} />
      {a.overduePlanItemIds.length > 0 && (
        <div className={inputs.split}>
          <p className={styles.notice}>예정한 달이 지난 계획 {a.overduePlanItemIds.length}건은 예상에서 뺐어요.</p>
          <Link to="/tax/plan" className={`${ui.button} ${ui.linkButton}`}>지출계획 확인</Link>
        </div>
      )}
      {a.status === 'READY' ? (
        <>
          <Shares year={a.taxYear} totals={a.totals} total={d.total} />
          <Calculation analysis={a} d={d} rates={rates} />
          {!forecast && a.overduePlanItemIds.length === 0 && (
            <section aria-labelledby="tax-plan-guide" className={ui.card}>
              <Entry id="tax-plan-guide" title="지출계획 (선택)" to="/tax/plan" action="지출계획 적기">
                앞으로 크게 쓸 일이 있으면 적어 보세요. 예상 소득공제액도 함께 볼 수 있어요.
              </Entry>
            </section>
          )}
        </>
      ) : (
        <section aria-labelledby="tax-inputs-guide" className={ui.card}>
          <Entry id="tax-inputs-guide" title="입력자료" to="/tax/inputs" action="입력자료 넣기">
            아직 쓴 금액이 없어 현재를 0원으로 계산했어요. 지금까지 쓴 금액을 넣으면 현재 달성도를 볼 수 있어요.
          </Entry>
        </section>
      )}
    </>
  )
}

/** 자료 기준일·예상 총급여(TAX-36). */
function Facts({ analysis: a }: { analysis: TaxAnalysisView }) {
  const income = useAmountText('income')
  return (
    <dl className={styles.facts}>
      <div><dt>기준일</dt><dd>{asOfText(a.asOfDateMin, a.asOfDateMax)}</dd></div>
      <div><dt>총급여</dt><dd>{income(a.totalSalary)}</dd></div>
    </dl>
  )
}

/** 소득공제액과 한도별 달성도. 계획이 있으면 막대 하나에 현재와 계획 반영 예상을 겹친다. */
function Achievement({ analysis: a, d, rates }: { analysis: TaxAnalysisView; d: Deduction; rates: LawRates }) {
  const won = useAmountText('expense')
  const f = a.forecast?.deduction
  return (
    <section aria-label="소득공제 요약" className={ui.card}>
      <dl className={styles.headline}>
        <div>
          <dt>
            현재 소득공제액{a.estimated && <span className={`${styles.badge} ${styles.inlineBadge}`}>추정</span>}
            <HelpButton title="소득공제액">세금을 매기는 기준 금액(과세표준)에서 빼는 금액이에요. 돌려받는 세금인 환급액과는 달라요.</HelpButton>
          </dt>
          <dd className={styles.big}>{won(d.amount)}</dd>
        </div>
        {f && <div><dt className={styles.expected}>계획 반영 예상</dt><dd className={`${styles.big} ${styles.brand}`}>{won(f.amount)}</dd></div>}
      </dl>
      {f && (
        <>
          <p className={ui.muted}>현재에 적어 둔 계획만 더한 예상이에요. 평소 생활비는 들어 있지 않고, 환급액이 아니에요.</p>
          <p aria-hidden="true" className={styles.legend}><span><i />현재</span><span><i className={styles.more} />예상 추가분</span></p>
        </>
      )}
      <dl className={styles.summary}>
        <Progress title="최저사용금액" now={d.total} expected={f?.total} base={d.threshold} reached={d.thresholdReached}
          help={`총급여의 ${rates.minSpendRatePct}%예요. 전체 사용액이 이 금액을 넘어야 공제가 시작돼요.`} />
        <Progress title="인정공제액" now={d.basicUsed} expected={f?.basicUsed} base={d.basicLimit} amount
          help="기본한도 안에서 인정된 공제액이에요. 아래 비율은 기본한도에서 차지하는 몫이에요." />
        <Progress title="추가인정공제액" subtitle={extraCategories(d)} now={d.extraUsed} expected={f?.extraUsed} base={d.extraCap} amount
          help={`기본한도를 넘은 공제액 가운데 ${extraCategories(d)}에서 추가로 인정된 금액이에요. 아래 비율은 추가한도에서 차지하는 몫이에요.`} />
      </dl>
      {a.forecast && a.forecast.completedAmount > 0 && (
        <p className={ui.muted}>완료한 계획 {won(a.forecast.completedAmount)}은 입력자료에 아직 없어서 예상에 넣어 두었어요.</p>
      )}
      {!f && <p className={ui.muted}>소득공제액은 환급액이 아니에요.</p>}
    </section>
  )
}

type ProgressProps = { title: string; help: string; now: number; expected: number | undefined; base: number; reached?: boolean; amount?: boolean; subtitle?: string }

/** 막대는 장식이다. 100%를 넘으면 가득 채우고, 정확한 값은 수치가 알린다. */
function Progress({ title, help, now, expected, base, reached = false, amount = false, subtitle }: ProgressProps) {
  const won = useAmountText('expense')
  const nowPct = achieved(now, base)
  const expectedPct = reached || expected === undefined ? undefined : achieved(expected, base)
  return (
    <div>
      <dt><span className={styles.summaryTitle}>{title}<HelpButton title={title}>{help}</HelpButton></span>{subtitle && <span className={styles.sub}>{subtitle}</span>}</dt>
      <dd className={styles.big}>
        {amount
          ? <>{expected !== undefined && <span className={ui.srOnly}>현재 </span>}{won(now)}</>
          : reached ? '충족' : expectedPct === undefined ? nowPct : <><span className={ui.srOnly}>현재 </span>{nowPct}<span aria-hidden="true"> → </span><span className={ui.srOnly}>, 예상 </span>{expectedPct}</>}
      </dd>
      <dd aria-hidden="true" data-meter="" className={styles.meter}>
        {expectedPct !== undefined && <span className={styles.more} style={{ width: expectedPct }} />}
        <span style={{ width: reached ? '100%' : nowPct }} />
      </dd>
      <dd className={`${styles.sub} ${styles.ends}`}><span>{amount ? `한도의 ${nowPct}` : <>현재 {won(now)}</>}</span><span>{amount ? '한도' : '기준'} {won(base)}</span></dd>
      {expected !== undefined && !reached && <dd className={`${styles.sub} ${styles.start}`}>예상 {won(expected)}{amount && ` (한도의 ${expectedPct})`}</dd>}
    </div>
  )
}

/** [계산 과정 보기]로 펼치는 현재 소득공제액의 계산. */
function Calculation({ analysis, d, rates }: { analysis: TaxAnalysisView; d: Deduction; rates: LawRates }) {
  const won = useAmountText('expense')
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="tax-calc-title" className={ui.card}>
      <div className={inputs.split}>
        <h2 id="tax-calc-title">계산 과정</h2>
        <button type="button" className={ui.button} aria-expanded={open} aria-controls="tax-calc-steps" onClick={() => setOpen(!open)}>
          계산 과정 보기
        </button>
      </div>
      <div id="tax-calc-steps" hidden={!open}>
        <CalcSteps analysis={analysis} d={d} rates={rates} />
      </div>
      <p className={ui.muted}>
        {d.thresholdReached
          ? <>참고: 기본한도까지 남은 공제 여유 {won(d.basicLimit - d.basicUsed)}</>
          : <>최저사용금액까지 {won(d.remainingToThreshold)} 남았어요.</>}
      </p>
    </section>
  )
}

/** 사용 비율(TAX-32~34). 분모는 연도 합계표 12칸의 합이고, 공제율·한도 사용률과 다른 숫자임을 적는다. */
function Shares({ year, totals: t, total }: { year: number; totals: SpendingTotals; total: number }) {
  const won = useAmountText('expense')
  const byCategory = CATEGORIES.map(([key, label]) => [label, t[`credit${key}`] + t[`debit${key}`] + t[`cash${key}`]] as const)
  const sum = (method: 'credit' | 'debit' | 'cash') => CATEGORIES.reduce((n, [key]) => n + t[`${method}${key}`], 0)
  const byMethod = [['신용카드', sum('credit')], ['체크카드', sum('debit')], ['현금영수증', sum('cash')]] as const
  return (
    <section aria-labelledby="tax-share-title" className={ui.card}>
      <div className={inputs.titleWithHelp}>
        <h2 id="tax-share-title">사용 비율</h2>
        <HelpButton title="사용 비율">
          {`${year}년에 입력한 전체 공제대상액(연도 합계표 12칸의 합)에서 차지하는 비율이에요. 공제율이나 한도 사용률과는 다른 숫자예요. 소수 첫째 자리로 반올림해 합이 100.0%가 아닐 수 있어요.`}
        </HelpButton>
      </div>
      <dl className={styles.figures}><div><dt>비율 기준: 전체 공제대상액</dt><dd>{won(total)}</dd></div></dl>
      {total === 0 ? <p className={ui.status}>입력 합계가 0원이라 비율을 계산하지 않아요.</p> : (
        <>
          <ShareTable caption="소비구분별" rows={byCategory} total={total} />
          <ShareTable caption="결제수단별" rows={byMethod} total={total} />
        </>
      )}
    </section>
  )
}

function ShareTable({ caption, rows, total }: { caption: string; rows: readonly (readonly [string, number])[]; total: number }) {
  return (
    <table className={styles.shares}>
      <caption>{caption}</caption>
      <tbody>
        {rows.map(([label, amount]) => {
          const share = percent(amount, total) ?? '0.0%'
          return (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td aria-hidden="true"><span className={styles.bar}><span style={{ width: share }} /></span></td>
              <td>{share}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** [계산 과정 보기](TAX-71, D20). 최저사용금액 차감 → 공제율 적용 → 한도 순이고 마지막 금액은 소득공제액이다. 화면이 다시 계산하지 않는다. */
function CalcSteps({ analysis: a, d, rates }: { analysis: TaxAnalysisView; d: Deduction; rates: LawRates }) {
  const formatWonText = useAmountFormatter('expense')
  const won = useAmountText('expense')
  const income = useAmountText('income')
  const parts: [string, number, number][] = [
    ['신용카드', d.credit, rates.rateCreditPct],
    ['체크카드·현금영수증', d.debitCash, rates.rateDebitCashPct],
    ...(d.cultureByMethod ? [] : [['문화체육', d.culture, rates.rateCulturePct] as [string, number, number]]),
    ['전통시장', d.market, rates.rateMarketPct],
    ...(rates.rateTransitPct === null ? [] : [['대중교통', d.transit, rates.rateTransitPct] as [string, number, number]]),
  ]
  return (
    <div className={styles.calc}>
      <ol>
        <li>
          <h3>1. 최저사용금액 차감</h3>
          <dl>
            <dt>최저사용금액 = 총급여 {income(a.totalSalary)} × {rates.minSpendRatePct}%</dt><dd>{won(d.threshold)}</dd>
            <dt>전체 사용액</dt><dd>{won(d.total)}</dd>
            {d.thresholdReached && <>
              <dt className={styles.withHelp}>
                차감액
                <HelpButton title="차감액">
                  {`최저사용금액만큼은 공제하지 않아요. ${parts.map(([label]) => label).join(' → ')} 순서로 최저사용금액을 채우고, 채운 금액에 각 공제율을 곱해 빼요.`}
                </HelpButton>
              </dt>
              <dd>− {won(d.thresholdCut)}</dd>
            </>}
          </dl>
          {!d.thresholdReached && <p>전체 사용액이 최저사용금액 이하라 여기서 끝나요. 소득공제액은 0원이에요.</p>}
        </li>
        {d.thresholdReached && <>
          <li>
            <div className={styles.withHelp}>
              <h3>2. 공제율 적용</h3>
              {d.cultureByMethod && <HelpButton title="문화체육 공제율">{`총급여가 ${formatWon(rates.bracketBoundary)}를 넘어 문화체육은 원래 결제수단의 일반으로 계산해요.`}</HelpButton>}
              {d.transitByMethod && <HelpButton title="대중교통 공제율">{`${a.taxYear}년 귀속은 대중교통 공제율이 따로 없어 원래 결제수단의 일반으로 계산해요.`}</HelpButton>}
            </div>
            <ul>{parts.map(([label, amount, rate]) => <li key={label}>{label} {won(amount)} × {rate}%</li>)}</ul>
            <dl>
              <dt>공제율을 곱한 합계</dt><dd>{won(d.beforeThresholdCut)}</dd>
              <dt>공제 가능 금액 = 합계 − 차감액</dt><dd>{won(d.deductible)}</dd>
            </dl>
          </li>
          <li>
            <h3>3. 한도</h3>
            <dl>
              <dt>기본한도</dt><dd>{won(d.basicLimit)}</dd>
              <dt>인정공제액</dt><dd>{won(d.basicUsed)}</dd>
              <dt className={styles.withHelp}>
                추가인정공제액
                <HelpButton title="추가인정공제액">
                  {`기본한도를 넘은 공제액 가운데 ${extraCategories(d)} 공제액 ${formatWonText(d.extraEligible)}까지, 상한 ${formatWonText(d.extraCap)} 안에서 더 인정해요.`}
                </HelpButton>
              </dt><dd>{won(d.extraUsed)}</dd>
            </dl>
          </li>
        </>}
      </ol>
      <dl className={styles.calcTotal}>
        <dt>소득공제액 = 인정공제액 + 추가인정공제액</dt><dd>{won(d.amount)}</dd>
      </dl>
    </div>
  )
}
