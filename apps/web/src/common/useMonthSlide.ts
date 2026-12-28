import { useLayoutEffect, useRef, type RefObject } from 'react'

const DISTANCE = 18

/** 달이 바뀌면 본문이 이동 방향에서 밀려 들어온다. 요소를 다시 마운트하지 않아 포커스와 스크롤을 건드리지 않는다. */
export function useMonthSlide(ref: RefObject<HTMLElement | null>, month: string) {
  const previous = useRef(month)
  useLayoutEffect(() => {
    if (previous.current === month) return
    const from = month > previous.current ? DISTANCE : -DISTANCE
    previous.current = month
    const element = ref.current
    if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const tokens = getComputedStyle(element)
    element.animate([{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: parseFloat(tokens.getPropertyValue('--motion-fast')), easing: tokens.getPropertyValue('--ease-out').trim() })
  }, [ref, month])
}
