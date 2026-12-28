import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import styles from './EmptyState.module.css'

type Props = {
  icon: IconName
  /** 비어 있는 이유. 화면 제목이 되어야 하면 heading 요소를 넘긴다. */
  title: ReactNode
  description?: ReactNode
  /** 다음 행동 하나. */
  action?: ReactNode
}

/** 화면이나 창 전체가 비었을 때의 안내. 카드 안의 짧은 빈 문구는 ui.status를 쓴다. */
export default function EmptyState({ icon, title, description, action }: Props) {
  return (
    <div className={styles.empty}>
      <span className={styles.icon}><Icon name={icon} size={24} /></span>
      <div className={styles.title}>{title}</div>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  )
}
