import { Link } from 'react-router'
import ui from '../../common/ui.module.css'
import styles from './analysis.module.css'

/** 입력자료도, 예상에 넣을 계획도 없을 때의 시작 안내. 지출계획은 선택이다. */
export default function StartCard({ year, lawPending = false }: { year: number; lawPending?: boolean }) {
  return (
    <section aria-labelledby="tax-start-title" className={ui.card}>
      <h2 id="tax-start-title">{year}년 소득공제를 시작해요</h2>
      {lawPending && <p className={styles.notice}>{year}년 귀속 세법은 준비 중이에요. 적은 내용은 저장되고, 세법이 등록되면 계산해요.</p>}
      <Entry title="입력자료" to="/tax/inputs" action="입력자료 넣기">총급여와 지금까지 쓴 금액을 넣으면 현재 달성도를 볼 수 있어요.</Entry>
      <Entry title="지출계획 (선택)" to="/tax/plan" action="지출계획 적기">앞으로 크게 쓸 일을 적으면 예상치와 유리한 결제수단을 볼 수 있어요.</Entry>
      <p className={ui.muted}>연초라 쓴 금액이 없다면 총급여만 넣고 지출계획을 적어도 돼요.</p>
    </section>
  )
}

type EntryProps = { id?: string; title: string; to: string; action: string; children: string }

/** 입력할 곳 하나의 안내와 이동 버튼. id를 주면 카드 하나를 혼자 쓰는 제목(h2)이다. */
export function Entry({ id, title, to, action, children }: EntryProps) {
  const Heading = id ? 'h2' : 'h3'
  return (
    <div className={styles.entry}>
      <Heading id={id}>{title}</Heading>
      <p className={ui.muted}>{children}</p>
      <Link to={to} className={`${ui.button} ${ui.primary} ${ui.linkButton}`}>{action}</Link>
    </div>
  )
}
