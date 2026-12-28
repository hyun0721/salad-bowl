import Icon from '../common/Icon'
import styles from './CoverageCalendar.module.css'
import type { CoverageMonth } from './coverageApi'

type Props = {
  year: number
  today: Date
  coverage: CoverageMonth[]
  /** 방금 업로드로 새로 등록된 달을 가리는 기준: 업로드 전에 등록돼 있던 달. 없으면 채우는 움직임도 없다. */
  registeredBefore?: ReadonlySet<string>
  onPickMissing: (month: string) => void
  onPickRegistered: (entry: CoverageMonth) => void
}

export default function CoverageCalendar({ year, today, coverage, registeredBefore, onPickMissing, onPickRegistered }: Props) {
  const entries = new Map(coverage.map((c) => [c.month, c]))
  const thisYear = today.getFullYear()
  const thisMonth = today.getMonth() + 1

  return (
    <ul className={styles.grid}>
      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
        const month = `${year}-${String(m).padStart(2, '0')}`
        const label = `${m}월`
        const future = year > thisYear || (year === thisYear && m > thisMonth)
        const entry = entries.get(month)
        return (
          <li key={month}>
            {entry !== undefined ? (
              <button type="button" className={`${styles.cell} ${styles.registered} ${registeredBefore && !registeredBefore.has(month) ? styles.filled : ''}`}
                aria-label={`${year}년 ${label} 등록됨 ${entry.importedCount.toLocaleString('ko-KR')}건, 데이터 관리`}
                onClick={() => onPickRegistered(entry)}>
                <span className={styles.month}>{label}</span>
                <span className={styles.state}>
                  <span className={styles.check}><Icon name="check" size={16} /></span>
                  <span>{entry.importedCount.toLocaleString('ko-KR')}건</span>
                </span>
              </button>
            ) : future ? (
              <div className={`${styles.cell} ${styles.future}`}>
                <span className={styles.month}>{label}</span>
                <span className={styles.state}>예정</span>
              </div>
            ) : (
              <button type="button" className={`${styles.cell} ${styles.missing}`}
                aria-label={`${year}년 ${label} 미등록, 올리기`}
                onClick={() => onPickMissing(month)}>
                <span className={styles.month}>{label}</span>
                <span className={styles.state}>올리기</span>
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
