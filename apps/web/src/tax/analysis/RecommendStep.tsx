import type { ReactNode } from 'react'
import { AmountText, useAmountFormatter, useAmountText } from '../../common/AmountMask'
import HelpButton from '../../common/HelpButton'
import ui from '../../common/ui.module.css'
import inputs from '../inputs/inputs.module.css'
import type { Deduction, LawRates, Recommendation, TaxAnalysisView } from '../taxApi'
import { asOfText, CATEGORY_KEYS, CATEGORY_LABEL } from './format'
import CurrentGuideCard from './CurrentGuideCard'
import PendingNotice from './PendingNotice'
import { reasonText } from './reasonText'
import styles from './analysis.module.css'

type Props = { analysis: TaxAnalysisView; onPlan: () => void }

/**
 * ③ 추천. 저장된 계획이 있으면 그 계획으로 서버가 계산한 결과를, 없거나 바꿀 수 있는 금액이 0원이면
 * 현재 누계만으로 정한 추천(guide)을 보인다.
 */
export default function RecommendStep({ analysis, onPlan }: Props) {
  const { deduction, lawRates, guide, recommendation } = analysis
  if (analysis.status !== 'READY' || !deduction || !lawRates) return <PendingNotice analysis={analysis} />
  if (!recommendation) return guide && <CurrentGuideCard guide={guide} d={deduction} rates={lawRates} onPlan={onPlan} />
  return (
    <>
      {guide && nothingToMove(recommendation)
        && <CurrentGuideCard guide={guide} d={deduction} rates={lawRates} />}
      <Result analysis={analysis} d={deduction} rates={lawRates} r={recommendation} />
    </>
  )
}

/** 바꿀 수 있는 금액이 0원이라 비교할 것이 없다. "바꿔도 같다"와는 다르다. */
const nothingToMove = (r: Recommendation) => r.reasons.some(({ code }) => code === 'NO_FLEXIBLE_AMOUNT')

function Result({ analysis: a, d, rates, r }: { analysis: TaxAnalysisView; d: Deduction; rates: LawRates; r: Recommendation }) {
  const formatWon = useAmountFormatter('expense')
  const won = useAmountText('expense')
  const signed = useAmountText('expense', true)
  const income = useAmountFormatter('income')
  const share = r.methodShare
  const rows = CATEGORY_KEYS.map(([key, code]) => ({ key, label: CATEGORY_LABEL[code], now: r.current.allocation[key], best: r.recommended.allocation[key] }))
    .filter((row) => row.now.credit + row.now.debit + row.now.cash > 0)
  const asOf = asOfText(a.asOfDateMin, a.asOfDateMax)
  return (
    <section aria-labelledby="tax-reco-title" className={ui.card}>
      <div className={inputs.titleWithHelp}>
        <h2 id="tax-reco-title">추천 결과</h2>
        <HelpButton title="추천 결과">
          바꿀 수 있는 금액의 결제수단만 바꿔 연말 예상 소득공제액(현재 누계 + 지출계획)을 비교해요. 체크카드와 현금영수증은 공제율이 같아 한 묶음으로 다뤄요.
        </HelpButton>
      </div>
      <dl className={styles.figures}>
        <div>
          <dt className={styles.withHelp}>
            지금까지의 결제수단 비율
            <HelpButton title="지금까지의 결제수단 비율">
              현재 계획은 바꿀 수 있는 금액을 지금까지의 결제수단 비율로 나눈 거예요. 여기 비율은 연도 전체 기준이고, 표는 소비구분마다 그 소비구분의 비율로 나눠 서로 다를 수 있어요. 원 미만은 내리고 남는 원은 신용카드에 더해요.
            </HelpButton>
          </dt>
          <dd>
            {share
              ? `신용 ${share.creditPct.toFixed(1)}% · 체크 ${share.debitPct.toFixed(1)}% · 현금 ${share.cashPct.toFixed(1)}%`
              : '사용액이 없어 모두 신용카드로 둬요'}
          </dd>
        </div>
      </dl>
      {r.difference > 0 ? (
        <div className={inputs.tableScroll}>
          <table className={styles.allocation}>
            <caption>바꿀 수 있는 금액의 배분</caption>
            <thead><tr><th scope="col">소비구분</th><th scope="col">현재 계획</th><th scope="col">추천 배분</th></tr></thead>
            <tbody>
              {rows.map(({ key, label, now, best }) => (
                <tr key={key}>
                  <th scope="row">{label} <span className={styles.lineAmount}>{won(now.credit + now.debit + now.cash)}</span></th>
                  <td>
                    {([['신용카드', now.credit], ['체크카드', now.debit], ['현금영수증', now.cash]] as const)
                      .filter(([, amount]) => amount > 0).map(([method, amount]) => <Line key={method} label={method} amount={won(amount)} />)}
                  </td>
                  <td>
                    {best.credit === now.credit ? '현재 계획 그대로' : <>
                      <Line label="신용카드" amount={won(best.credit)} />
                      <Line label="체크카드·현금영수증" amount={won(best.debitCash)} />
                    </>}
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row">합계</th>
                <td>{won(rows.reduce((n, { now }) => n + now.credit + now.debit + now.cash, 0))}</td>
                <td>{won(rows.reduce((n, { best }) => n + best.credit + best.debitCash, 0))}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr><th scope="row">연말 예상 소득공제액</th><td>{won(r.current.yearEndDeduction)}</td><td>{won(r.recommended.yearEndDeduction)}</td></tr>
              <tr><th scope="row">현재 계획 대비 차이</th><td colSpan={2}>{signed(r.difference)}</td></tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p>
          {nothingToMove(r)
            ? '바꿀 수 있는 금액이 없어 결제수단을 비교하지 않았어요.'
            : <><span className={styles.badge}>차이 없음</span> 결제수단을 바꿔도 공제액이 같아 현재 계획을 유지해요.</>}
        </p>
      )}
      {r.difference === 0 && (
        <dl className={styles.figures}><div><dt>연말 예상 소득공제액</dt><dd>{won(r.current.yearEndDeduction)}</dd></div></dl>
      )}
      <section aria-labelledby="tax-reco-reasons" className={styles.subsection}>
        <h3 id="tax-reco-reasons">이유</h3>
        <ul>
          {r.reasons.map((reason) => {
            const { text, detail } = reasonText(reason, { deduction: d, rates, won: formatWon })
            const name = reason.category ? `${CATEGORY_LABEL[reason.category]} 추천 이유` : '추천 이유'
            return (
              <li key={`${reason.code}:${reason.category}`}>
                <div className={styles.withHelp}><span><AmountText>{text}</AmountText></span>{detail && <HelpButton title={name}>{detail}</HelpButton>}</div>
              </li>
            )
          })}
        </ul>
      </section>
      <section aria-labelledby="tax-reco-assumptions" className={styles.subsection}>
        <div className={styles.withHelp}>
          <h3 id="tax-reco-assumptions">가정</h3>
          <HelpButton title="가정">
            남은 기간 총액과 소비구분별 금액은 그대로 두고, 바꿀 수 있는 금액의 결제수단만 비교했어요. 카드 포인트·할인·연회비·전월실적은 고려하지 않아요.
          </HelpButton>
        </div>
        <ul className={styles.assumptions}>
          <li><AmountText>{`예상 총급여 ${income(a.totalSalary)} · ${a.taxYear}년 귀속 세법 v${a.law?.versionNo} · 자료 기준일 ${asOf}${a.estimated ? ' · 추정' : ''}`}</AmountText></li>
          <li>결과는 소득공제액이며 환급액이 아니에요.</li>
        </ul>
      </section>
    </section>
  )
}

/** 표 칸 안의 결제수단 한 줄. 이름은 작게 위에, 금액은 아래에 둔다. */
function Line({ label, amount }: { label: string; amount: ReactNode }) {
  return <span className={styles.line}><span className={styles.lineLabel}>{label}</span> <span className={styles.lineAmount}>{amount}</span></span>
}
