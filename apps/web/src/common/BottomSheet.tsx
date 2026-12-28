import { useRef, type ReactNode } from 'react'
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'
import Icon, { type IconName } from './Icon'
import { revealFocusedField } from './revealFocusedField'
import styles from './BottomSheet.module.css'
import overlay from './Overlay.module.css'
import ui from './ui.module.css'

type Props = {
  title: string
  triggerLabel: string
  triggerIcon: IconName
  triggerClassName?: string
  triggerText?: ReactNode
  isDisabled?: boolean
  onOpen?: () => void
  children: (opts: { close: () => void }) => ReactNode
}

/** 아이콘 버튼으로 여는 하단 시트. 손잡이와 제목은 고정하고 본문만 스크롤한다. Esc·바깥을 누르면 닫힌다.
 *  RAC Sheet는 안드로이드에서 닫힘이 끝나지 않아 배경이 남으므로 쓸어 닫기 대신 ModalOverlay와 CSS 애니메이션을 쓴다. */
export default function BottomSheet({ title, triggerLabel, triggerIcon, triggerClassName, triggerText, isDisabled, onOpen, children }: Props) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  // RAC는 시트가 열릴 때 포커스가 있던 요소로 닫힌 뒤 포커스를 돌려준다. 스크린 리더처럼 포커스 없이
  // 누르는 경우(가상 클릭)에는 그 요소가 body라 돌아갈 곳이 없으므로, 열기 직전에 트리거에 포커스를 둔다.
  const onOpenChange = (isOpen: boolean) => {
    if (!isOpen) return
    triggerRef.current?.focus()
    onOpen?.()
  }
  return (
    <DialogTrigger onOpenChange={onOpenChange}>
      <Button isDisabled={isDisabled} ref={triggerRef} aria-label={triggerLabel} className={triggerClassName ?? styles.trigger}>
        <Icon name={triggerIcon} />
        {triggerText != null && <span className={styles.triggerText}>{triggerText}</span>}
      </Button>
      <ModalOverlay isDismissable className={styles.backdrop}>
        <Modal ref={revealFocusedField} className={styles.sheet}>
          <Dialog className={`${styles.content} ${overlay.typography}`}>
            {({ close }) => (
              <>
                <span className={styles.handle} aria-hidden="true" />
                <div className={overlay.header}>
                  <Heading slot="title" className={overlay.dialogTitle}>{title}</Heading>
                  <Button aria-label="닫기" className={`${ui.button} ${ui.iconButton} ${ui.ghost}`} onPress={close}><Icon name="x" /></Button>
                </div>
                <div className={overlay.scrollBody}>{children({ close })}</div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
