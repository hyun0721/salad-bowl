import { AmountText, useAmountFormatter, useAmountText } from '../../common/AmountMask'
import CategoryIcon from '../../common/CategoryIcon'
import ui from '../../common/ui.module.css'
import { itemName, METHOD_LABEL } from '../plan/planItem'
import plan from '../plan/plan.module.css'
import type { AdviceCode, Deduction, Forecast, PlanItem, TaxAnalysisView } from '../taxApi'
import CurrentGuideCard from './CurrentGuideCard'
import { generalCategories } from './format'
import PendingNotice from './PendingNotice'
import styles from './analysis.module.css'

/** 추천. 예상에 넣을 계획이 있으면 그 계획의 결제수단을, 없으면 현재 누계만으로 정한 추천(guide)을 보인다. */
export default function RecommendStep({ analysis: a, items }: { analysis: TaxAnalysisView; items: PlanItem[] }) {
  if (!a.deduction || !a.lawRates) return <PendingNotice analysis={a} />
  if (!a.forecast) return a.guide && <CurrentGuideCard guide={a.guide} d={a.deduction} rates={a.lawRates} />
  return (
    <>
      <Result f={a.forecast} d={a.deduction} compare={a.status === 'READY'} />
      <ItemAdvice f={a.forecast} items={items} />
      <p className={`${ui.muted} ${plan.outside}`}>카드 포인트·할인·전월실적은 고려하지 않아요. 결과는 예상이에요.</p>
    </>
  )
}

const CONCLUSION: Partial<Record<AdviceCode, string>> = {
  SAME_NOW: '어느 결제수단이든 같아요', DEBIT_CASH: '체크카드·현금영수증이 유리해요', CREDIT: '신용카드가 유리해요',
}

/** compare는 지금까지의 결제수단 비율이 있을 때(입력자료가 있을 때)만 참이다. */
function Result({ f, d, compare }: { f: Forecast; d: Deduction; compare: boolean }) {
  const won = useAmountText('expense')
  const text = useAmountFormatter('expense')
  // 미정 항목의 추천은 모두 같은 코드다. 미정이 없으면 비교할 것이 없다.
  const conclusion = f.advice.map(({ code }) => CONCLUSION[code]).find(Boolean)
  return (
    <section aria-labelledby="tax-reco-title" className={ui.card}>
      <h2 id="tax-reco-title">남은 계획 추천</h2>
      <div className={styles.conclusion}>
        {conclusion ? (
          <>
            <p>아직 안 정한 {generalCategories(d)} 지출은</p>
            <p className={styles.big}>{conclusion}</p>
            {compare && f.difference > 0 && <p className={styles.sub}><AmountText>{`지금 비율대로 쓸 때보다 소득공제액이 ${text(f.difference)} 늘어나요.`}</AmountText></p>}
          </>
        ) : (
          <>
            <p className={styles.big}>비교할 계획이 없어요</p>
            <p className={styles.sub}>결제수단이 미정인 {generalCategories(d)} 지출이 있으면 비교해요.</p>
          </>
        )}
      </div>
      <dl className={styles.figures}>
        <div><dt>계획 반영 예상</dt><dd className={styles.big}>{won(f.deduction.amount)}</dd></div>
        {f.undecidedGeneral > 0 && <div><dt>신용카드로 써도 되는 금액</dt><dd className={styles.big}>{won(f.creditRoom)}</dd></div>}
      </dl>
      {f.undecidedGeneral > 0 && (
        <p className={ui.muted}>미정 일반 지출 {won(f.undecidedGeneral)} 가운데 이만큼은 신용카드로 써도 공제액이 줄지 않아요.</p>
      )}
    </section>
  )
}

function adviceText(code: AdviceCode, item: PlanItem): string {
  switch (code) {
    case 'DECIDED': return `${METHOD_LABEL[item.paymentMethod]}으로 정함`.replace('카드으로', '카드로')
    case 'METHOD_NEUTRAL': return '결제수단과 상관없이 공제액이 같아요'
    case 'SAME_NOW': return '지금은 어느 쪽이든 같아요'
    case 'DEBIT_CASH': return '체크카드·현금영수증 추천'
    case 'CREDIT': return '신용카드 추천'
  }
}

function ItemAdvice({ f, items }: { f: Forecast; items: PlanItem[] }) {
  const won = useAmountText('expense')
  const rows = f.advice.flatMap(({ itemId, code }) => {
    const item = items.find(({ id }) => id === itemId)
    return item ? [{ item, code }] : []
  })
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="tax-item-advice" className={plan.group}>
      <div className={plan.groupHead}><h2 id="tax-item-advice">항목별 추천</h2><span>남은 계획 {rows.length}건</span></div>
      <ul className={plan.list}>
        {rows.map(({ item, code }) => (
          <li key={item.id} className={plan.row}>
            <span className={plan.icon}><CategoryIcon name={item.categoryMajor} size={20} /></span>
            <div className={plan.info}>
              <span className={plan.name}>{itemName(item)}</span>
              <span className={code === 'DEBIT_CASH' || code === 'CREDIT' ? plan.advised : plan.sub}>{adviceText(code, item)}</span>
            </div>
            <span className={plan.amount}>{won(item.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
