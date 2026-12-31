import { Link } from 'react-router'
import { AmountText, useAmountFormatter } from '../../common/AmountMask'
import HelpButton from '../../common/HelpButton'
import ui from '../../common/ui.module.css'
import inputs from '../inputs/inputs.module.css'
import type { CurrentGuide, Deduction, LawRates } from '../taxApi'
import { ANY, generalGuide } from './conclusion'
import { extraCategories, generalCategories } from './format'
import styles from './analysis.module.css'

type Props = { guide: CurrentGuide; d: Deduction; rates: LawRates }

/**
 * 지출계획 없이 현재 누계와 세법만으로 정한 추천 결제수단. 결제수단에 따라 달라지는 일반 지출의 결론을 크게 쓰고
 * 나머지 소비구분은 덧붙인다. 소비를 늘리라는 문구는 쓰지 않는다(TAX-55).
 */
export default function CurrentGuideCard({ guide, d, rates }: Props) {
  const won = useAmountFormatter('expense')
  const general = generalGuide(guide, d, rates, won)
  const generalName = generalCategories(d)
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
      <p className={ui.muted}>{extraCategories(d)}은 {ANY}.</p>
      {!d.thresholdReached && <p className={ui.muted}>최저사용금액까지 <AmountText>{won(d.remainingToThreshold)}</AmountText> 남았어요.</p>}
      <div className={inputs.split}>
        <p>남은 지출계획을 적으면 예상 소득공제액도 비교해요.</p>
        <Link to="/tax/plan" className={`${ui.button} ${ui.primary} ${ui.linkButton}`}>지출계획으로 가기</Link>
      </div>
    </section>
  )
}
