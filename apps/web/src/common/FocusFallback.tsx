import { useEffect, type RefObject } from 'react'

/**
 * 창을 연 버튼이 창 안의 저장·삭제로 사라지면 RAC가 포커스를 되돌리지 못한다. 그때 대신 받을 곳으로 옮긴다.
 * 창의 내용으로 그려, 닫힘 애니메이션이 끝나 창이 사라질 때 실행되게 한다.
 */
export default function FocusFallback({ to }: { to: RefObject<HTMLElement | null> }) {
  useEffect(() => () => {
    // RAC가 다음 프레임에 연 버튼으로 되돌리므로 그 뒤에 확인한다.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const active = document.activeElement
      if (!active || active === document.body) to.current?.focus()
    }))
  }, [to])
  return null
}
