import { Link } from 'react-router'
import EmptyState from '../common/EmptyState'
import ui from '../common/ui.module.css'

/** 속한 그룹이 없을 때. 그룹이 없어도 홈(업로드 포함)·내 거래는 쓸 수 있다. */
export default function NoGroupNotice() {
  return (
    <section aria-labelledby="no-group-title" className={ui.card}>
      <EmptyState icon="users" title={<h2 id="no-group-title">아직 속한 그룹이 없어요</h2>}
        description="그룹을 만들어 초대 링크로 가족·친구를 부르거나, 받은 초대 링크를 열어 합류해요. 그룹이 없어도 홈의 업로드와 내 거래는 그대로 쓸 수 있어요."
        action={<Link to="/groups" className={`${ui.button} ${ui.primary} ${ui.linkButton}`}>그룹 만들기</Link>} />
    </section>
  )
}
