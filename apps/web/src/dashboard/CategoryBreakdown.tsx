import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import ui from '../common/ui.module.css'
import { percent } from './percent'
import styles from './CategoryBreakdown.module.css'
import CategoryTransactionsDialog from './CategoryTransactionsDialog'
import { dashboardApi, type MonthlySummary } from './dashboardApi'
import DonutBreakdown from './DonutBreakdown'
import DistributionBars from './DistributionBars'
import ChartViewToggle from './ChartViewToggle'
import trendStyles from './CategoryTrend.module.css'

type Props = { groupId: number; month: string; summary: MonthlySummary; introPlayed: Set<string> }

export default function CategoryBreakdown({ groupId, month, summary, introPlayed }: Props) {
  const [view, setView] = useState('chart')
  const memberQuery = useQuery({
    queryKey: ['summary', groupId, month, 'members'],
    queryFn: () => dashboardApi.memberCategories(groupId, month),
    enabled: view === 'list',
  })
  const memberData = memberQuery.isSuccess ? memberQuery.data : undefined
  const [category, setCategory] = useState<string | null>(null)
  const scope = `${groupId}:${month}`
  const [legend, setLegend] = useState({ scope, expanded: false })
  if (legend.scope !== scope) setLegend({ scope, expanded: false })
  const expanded = legend.scope === scope && legend.expanded
  const items = useMemo(() => summary.byCategory.filter((item) => item.expense > 0)
    .sort((a, b) => b.expense - a.expense || a.category.localeCompare(b.category)), [summary.byCategory])
  const total = useMemo(() => items.reduce((sum, item) => sum + item.expense, 0), [items])
  const slices = useMemo(() => items.map((item) => ({
    id: item.category, label: item.category, value: item.expense, detail: percent(item.expense, total),
  })), [items, total])

  return (
    <section aria-labelledby="category-title" className={`${ui.card} ${styles.card}`}>
      <div className={trendStyles.header}>
        <h2 id="category-title">대분류 분포</h2>
        <ChartViewToggle title="대분류 분포" value={view} onChange={setView} />
      </div>
      {view === 'list' && summary.byCategory.length > 0 ? <DistributionBars positiveTotal={total} members={summary.byMember} onSelect={setCategory}
        rows={summary.byCategory.map((item) => ({ id: item.category, label: item.category, value: item.expense,
          memberExpenses: memberData && summary.byMember.map((member) => ({ userId: member.userId,
            expense: memberData.filter((row) => row.major === item.category && row.userId === member.userId)
              .reduce((sum, row) => sum + row.expense, 0),
          })),
        }))} /> : items.length === 0 ? <p className={ui.status}>지출이 없어요.</p> : (
        <DonutBreakdown categoryIcons slices={slices} total={summary.expense} onSelect={setCategory}
          expanded={expanded} onExpandedChange={(next) => setLegend({ scope, expanded: next })} introPlayed={introPlayed} introId="major" />
      )}
      <CategoryTransactionsDialog groupId={groupId} month={month} category={category} onClose={() => setCategory(null)} />
    </section>
  )
}
