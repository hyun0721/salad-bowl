import { useCallback, useEffect, useState } from 'react'
import type { ChartIntro } from '../common/DonutChart'
import { useMediaQuery } from '../common/useMediaQuery'

const DURATION_MS = 700

/**
 * 도넛과 목록 막대를 화면에 처음 들어올 때 한 번만 재생한다.
 * 달을 옮기면 카드가 다시 마운트되므로 재생했는지는 대시보드 화면이 played에 기억한다.
 */
export function useChartIntro(played: Set<string>, id: string) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [state, setState] = useState<ChartIntro>(() => played.has(id) ? 'done' : 'wait')
  const intro = reducedMotion ? 'done' : state
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element || intro !== 'wait') return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      played.add(id)
      setState('play')
    }, { threshold: 0.2 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [intro, played, id])
  useEffect(() => {
    if (state !== 'play') return
    const timer = setTimeout(() => setState('done'), DURATION_MS)
    return () => clearTimeout(timer)
  }, [state])
  return { ref, intro }
}
