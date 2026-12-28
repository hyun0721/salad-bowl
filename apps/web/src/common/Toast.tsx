import {
  Button, Text, UNSTABLE_Toast as AriaToast, UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue, UNSTABLE_ToastRegion as AriaToastRegion,
} from 'react-aria-components'
import Icon from './Icon'
import { BOWL, PIECES } from './saladBowlShapes'
import styles from './Toast.module.css'

// 앱 전체에서 하나의 큐를 쓴다. RAC Toast는 1.22.1에서 UNSTABLE API라 이 파일 밖에서는 쓰지 않는다.
const queue = new ToastQueue<{ message: string; bowl?: boolean }>({ maxVisibleToasts: 3 })

/** 성공 알림. 오류는 놓치지 않게 인라인으로 두고 여기로 보내지 않는다. bowl이면 샐러드 볼에 재료가 담기는 그림을 붙인다. */
// oxlint-disable-next-line react/only-export-components
export function toast(message: string, { bowl }: { bowl?: boolean } = {}) {
  queue.add({ message, bowl }, { timeout: 4000 })
}

/** 테스트 전용: 테스트 사이에 남은 알림을 지운다. */
// oxlint-disable-next-line react/only-export-components
export function clearToasts() {
  queue.clear()
}

const INGREDIENTS = PIECES.filter((piece) => !piece.pour)

const saladBowl = (
  <svg viewBox="40 60 432 360" width="38" height="32" aria-hidden="true" focusable="false" className={styles.bowl}>
    {INGREDIENTS.map((piece) => (
      <g key={piece.id} className={styles.ingredient} style={{ animationDelay: `${120 + piece.step * 80}ms` }}>{piece.node}</g>
    ))}
    {BOWL}
  </svg>
)

export default function ToastRegion() {
  return (
    <AriaToastRegion queue={queue} aria-label="알림" className={styles.region}>
      {({ toast: item }) => (
        <AriaToast toast={item} className={styles.toast}>
          {item.content.bowl && saladBowl}
          <ToastContent className={styles.content}>
            <Text slot="title">{item.content.message}</Text>
          </ToastContent>
          <Button slot="close" aria-label="알림 닫기" className={styles.close}><Icon name="x" size={18} /></Button>
        </AriaToast>
      )}
    </AriaToastRegion>
  )
}
