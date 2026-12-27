import { AmountText, useAmountFormatter } from '../../common/AmountMask'
import HelpButton from '../../common/HelpButton'
import ui from '../../common/ui.module.css'
import inputs from '../inputs/inputs.module.css'
import type { CurrentGuide, Deduction, LawRates } from '../taxApi'
import { extraCategories } from './format'
import styles from './analysis.module.css'

type Props = { guide: CurrentGuide; d: Deduction; rates: LawRates; onPlan?: () => void }

const ANY = '어느 결제수단이든 같아요'

/**
 * 지출계획 없이 현재 누계와 세법만으로 정한 추천 결제수단. 결제수단에 따라 달라지는 일반 지출의 결론을 크게 쓰고
 * 나머지 소비구분은 덧붙인다. 소비를 늘리라는 문구는 쓰지 않는다(TAX-55). onPlan이 있으면 지출계획으로 가는 버튼을,
 * 없으면(저장한 계획이 있을 때) 그 계획을 반영하지 않았다는 안내를 둔다.
 */
export default function CurrentGuideCard({ guide, d, rates, onPlan }: Props) {
  const won = useAmountFormatter('expense')
  const general = generalGuide(guide, d, rates, won)
  const generalName = d.highBracket ? '일반·문화체육' : '일반'
  return (
    <section aria-labelledby="tax-guide-title" className={ui.card}>
      <div className={inputs.titleWithHelp}>
        <h2 id="tax-guide-title">현재 기준 추천</h2>
        <HelpButton title="현재 기준 추천">
          지금까지 입력한 사용액과 적용 세법만으로 정한 추천이에요. 지출계획과 앞으로 쓸 금액은 반영하지 않아요. 카드 포인트·할인·연회비·전월실적은 고려하지 않아요.
        </HelpButton>
      </div>
      <div className={styles.conclusion}>
        <p>앞으로 {generalName} 지출은</p>
        <p className={styles.big}>{general.method}</p>
        <div className={`${styles.sub} ${styles.withHelp}`}>
          <p><AmountText>{general.note}</AmountText></p>
          <HelpButton title={`${generalName} 추천`}>{general.detail}</HelpButton>
        </div>
      </div>
      <p className={ui.muted}>{extraCategories(d.highBracket)}은 {ANY}.</p>
      {!d.thresholdReached && <p className={ui.muted}>최저사용금액까지 <AmountText>{won(d.remainingToThreshold)}</AmountText> 남았어요.</p>}
      {!onPlan && <p className={ui.muted}>저장한 지출계획은 반영하지 않은 결과예요.</p>}
      {onPlan && (
        <div className={inputs.split}>
          <p>지출계획을 저장하면 연말 예상 소득공제액도 비교해요.</p>
          <div className={inputs.actions}>
            <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onPlan}>② 지출계획으로 가기</button>
          </div>
        </div>
      )}
    </section>
  )
}

function generalGuide({ code, creditRoom }: CurrentGuide, d: Deduction, rates: LawRates, won: (amount: number) => string) {
  const debit = `체크카드·현금영수증 ${rates.rateDebitCashPct}%`
  const credit = `신용카드 ${rates.rateCreditPct}%`
  switch (code) {
    case 'DEBIT_CASH':
      return {
        method: '체크카드·현금영수증이 유리해요', note: `공제율 ${rates.rateDebitCashPct}% · ${credit}`,
        detail: `신용카드 사용액이 최저사용금액 ${won(d.threshold)}을 채워, 앞으로 쓰는 금액은 공제율이 높은 체크카드·현금영수증이 유리해요. 공제 한도에 닿으면 차이가 없어져요.`,
      }
    case 'CREDIT_ROOM_THEN_DEBIT_CASH':
      return {
        method: '체크카드·현금영수증이 유리해요', note: `신용카드도 ${won(creditRoom ?? 0)}까지는 공제액이 같아요`,
        detail: `최저사용금액 ${won(d.threshold)}은 신용카드 사용액부터 채워요. 신용카드가 그 금액에 이를 때까지는 무엇으로 써도 공제액이 같고, 넘으면 공제율이 ${debit}, ${credit}로 달라져요. 공제 한도에 닿으면 차이가 없어져요.`,
      }
    case 'CREDIT':
      return {
        method: '신용카드가 유리해요', note: `공제율 ${rates.rateCreditPct}% · ${debit}`,
        detail: '적용 세법의 신용카드 공제율이 더 높아요. 신용카드 사용액이 최저사용금액에 이르기 전이나 공제 한도에 닿은 뒤에는 차이가 없을 수 있어요.',
      }
    case 'SAME_RATE':
      return { method: ANY, note: `공제율 ${rates.rateCreditPct}%`, detail: '적용 세법의 신용카드와 체크카드·현금영수증 공제율이 같아요.' }
    case 'LIMIT_REACHED':
      return { method: ANY, note: '이 지출로는 공제액이 더 늘지 않아요', detail: `이 지출로 받을 수 있는 공제액을 이미 다 채웠어요. 추가한도는 ${extraCategories(d.highBracket)}에서 나온 공제액만큼만 인정돼요.` }
  }
}
