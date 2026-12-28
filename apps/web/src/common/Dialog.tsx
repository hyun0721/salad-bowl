import type { ReactNode } from 'react'
import { Dialog as AriaDialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { useNarrowWhileOpen } from './useMediaQuery'
import { useDialogHistory } from './DialogHistory'
import { revealFocusedField } from './revealFocusedField'
import styles from './Overlay.module.css'
import ui from './ui.module.css'
import Icon from './Icon'

type FrameProps = {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** 제목 왼쪽의 장식 아이콘. 창의 접근성 이름은 제목 글자만 쓴다. */
  titleIcon?: ReactNode
  /** 좁은 화면 시트의 바탕을 페이지 색으로 깔아 안쪽 흰 카드를 구분한다. */
  tinted?: boolean
  closeDisabled?: boolean
  closeOnOutsideClick?: boolean
  fullHeight?: boolean
  wide?: boolean
  /** 좁은 화면에서도 아래 시트가 아니라 가운데 창으로 연다(소득공제 창, TAX-76). */
  centered?: boolean
  pinnedHeader?: boolean
  footer?: ReactNode
  headerAction?: ReactNode
  children: (opts: { close: () => void }) => ReactNode
}

/** 넓은 화면은 가운데 모달, 좁은 화면은 아래에서 올라오는 시트(centered면 가운데 모달). 포커스 가두기·Esc·복귀는 RAC가 맡는다. */
export function DialogFrame(props: FrameProps) {
  const { isOpen, onOpenChange, title, titleIcon, tinted = false, closeDisabled = false, closeOnOutsideClick = false, fullHeight = false, wide = false, centered = false, pinnedHeader = false, headerAction, footer, children } = props
  const narrow = useNarrowWhileOpen(isOpen)
  useDialogHistory(isOpen, closeDisabled, onOpenChange)

  const sheet = narrow && !centered
  // 하단 창은 늘 제목을 고정하고 본문만 스크롤한다. pinnedHeader 창은 본문이 스크롤할 영역을 직접 정한다.
  const scrollBody = footer != null || (sheet && !pinnedHeader)

  const body = (close: () => void) => (
    <>
      <div className={styles.header}>
        {titleIcon && <span className={styles.titleIcon} aria-hidden="true">{titleIcon}</span>}
        <Heading slot="title" level={2} className={styles.dialogTitle}>{title}</Heading>
        {headerAction}
      </div>
      {scrollBody ? <div className={styles.scrollBody}>{children({ close })}</div> : children({ close })}
      {footer != null && <div className={styles.footer}>{footer}</div>}
    </>
  )
  // RAC Sheet는 닫힘을 IntersectionObserver로만 기다려, 안드로이드에서 시트가 화면 끝에 걸치면 배경이 남아 탭을 막는다.
  // 좁은 화면도 같은 ModalOverlay에 CSS 애니메이션을 달아 애니메이션이 끝나면 닫히게 한다.
  const sheetClass = fullHeight ? `${styles.modalSheet} ${styles.fullSheet}` : styles.modalSheet
  const modalClass = wide ? `${styles.modal} ${styles.wide}` : styles.modal
  const pinned = pinnedHeader || scrollBody ? ` ${styles.pinned}` : ''
  const backdropClass = sheet ? styles.sheetBackdrop : narrow ? `${styles.backdrop} ${styles.centeredNarrow}` : styles.backdrop
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable={closeOnOutsideClick && !closeDisabled}
      isKeyboardDismissDisabled={closeDisabled} className={backdropClass}>
      <Modal ref={narrow ? revealFocusedField : undefined} className={(sheet ? sheetClass : modalClass) + pinned + (sheet && tinted ? ` ${styles.tinted}` : '')}>
        <AriaDialog className={`${styles.content} ${styles.typography}`}>{({ close }) => body(close)}</AriaDialog>
      </Modal>
    </ModalOverlay>
  )
}

type Props = { title: string; onClose: () => void; closeDisabled?: boolean; centered?: boolean; footer?: ReactNode; children: ReactNode }

/** 화면이 조건부로 그려서 여닫는 대화상자. 기존 Modal과 사용법이 같다. */
export default function Dialog({ title, onClose, closeDisabled = false, centered, footer, children }: Props) {
  return (
    <DialogFrame isOpen onOpenChange={(open) => { if (!open && !closeDisabled) onClose() }}
      title={title} closeDisabled={closeDisabled} centered={centered} footer={footer}
      headerAction={<button type="button" className={`${ui.button} ${ui.iconButton} ${ui.ghost}`} aria-label="닫기" disabled={closeDisabled} onClick={onClose}><Icon name="x" /></button>}>
      {() => children}
    </DialogFrame>
  )
}
