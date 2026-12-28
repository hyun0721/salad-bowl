import { useId, type ReactNode } from 'react'
import { Button, Dialog, Heading, Popover } from 'react-aria-components'
import Icon from './Icon'
import styles from './Overlay.module.css'
import ui from './ui.module.css'

/**
 * 넓은 화면은 트리거 아래 팝오버, 좁은 화면은 하단 시트로 띄운다. 시트는 손잡이와 제목을 고정하고 본문만 스크롤한다.
 * 모양은 부모가 useNarrowWhileOpen으로 정한다.
 */
// Modal은 닫힌 상태에서 Select가 컬렉션을 수집하지 못하므로 모바일도 Popover를 쓴다.
// closeButton: 넓은 화면 팝오버의 오른쪽 위 닫기(X). 고르면 닫히는 선택 목록(Select·DateTimePicker)에는 달지 않는다. 시트에는 늘 있다.
export function ResponsiveOverlay({ mobile, title, children, dialog = true, closeButton = false }: { mobile: boolean; title: string; children: ReactNode; dialog?: boolean; closeButton?: boolean }) {
  const titleId = useId()
  const close = (className = '') => (
    <Button slot="close" aria-label="닫기" className={`${ui.button} ${ui.iconButton} ${ui.ghost} ${className}`}><Icon name="x" /></Button>
  )
  return mobile ? (
    <Popover placement="bottom start" className={`${styles.sheet} ${styles.pinned}`}>
      <Dialog aria-labelledby={titleId} className={`${styles.content} ${styles.typography}`}>
        <div className={styles.header}>
          <Heading id={titleId} slot="title" className={styles.dialogTitle}>{title}</Heading>
          {close()}
        </div>
        <div className={styles.scrollBody}>{children}</div>
      </Dialog>
    </Popover>
  ) : !dialog ? (
    // 단순 목록(Select)은 대화상자가 아니다. Dialog를 빼도 모달 Popover가 스스로 role=dialog를 단다(isNonModal이면 underlay가 사라져 바깥 클릭이 뚫린다). 이름만 붙인다. DatePicker만 Dialog가 필요하다.
    <Popover placement="bottom start" offset={4} aria-label={title} className={`${styles.popover} ${styles.typography}`}>{children}</Popover>
  ) : (
    <Popover placement="bottom start" offset={4} className={styles.popover}>
      <Dialog aria-label={title} className={`${styles.dialog} ${styles.typography}`}>{closeButton && close(styles.close)}{children}</Dialog>
    </Popover>
  )
}
