import { useMemo, useState, type ReactNode } from 'react'
import { Cell, Column, Row, Table, TableBody, TableHeader, type Key, type TableProps, type SortDescriptor } from 'react-aria-components'
import Icon from './Icon'
import styles from './DataTable.module.css'
import { visibleGroups } from './visibleGroups'

export type DataColumn<T> = {
  id: string
  label: string
  isRowHeader?: boolean
  align?: 'end'
  width?: string
  /** 있으면 이 열 머리글로 정렬한다. 처음에는 서버가 준 순서를 그대로 둔다. */
  sortValue?: (item: T) => string | number
  render: (item: T) => ReactNode
}

const GROUP_HEADER = Symbol('groupHeader')
type GroupHeader = { id: Key; [GROUP_HEADER]: ReactNode }

type Props<T extends { id: Key }> = {
  label: string
  columns: DataColumn<T>[]
  items: T[]
  visibleRows?: { count: number; onSort: () => void }
  sortDescriptor?: SortDescriptor
  onSortChange?: (sort: SortDescriptor) => void
  /** onToggle이 있으면 머리글 행에 포커스해 Enter로도 접고 펼친다. 머리글 안의 버튼은 사용처가 그린다. */
  grouping?: { key: (item: T) => string; header: (key: string) => ReactNode; isCollapsed?: (key: string) => boolean; onToggle?: (key: string) => void }
  rowText: (item: T) => string
  currentId?: Key | null
  onRowAction?: (id: Key) => void
  selection?: Pick<TableProps, 'selectionMode' | 'selectionBehavior' | 'selectedKeys' | 'onSelectionChange' | 'disabledKeys'>
}

export default function DataTable<T extends { id: Key }>({ label, columns, items, rowText, currentId, onRowAction, visibleRows, selection, sortDescriptor, onSortChange, grouping }: Props<T>) {
  const [internalSort, setSort] = useState<SortDescriptor>()
  const sort = sortDescriptor ?? internalSort
  const sorted = useMemo(() => {
    const value = columns.find((c) => c.id === sort?.column)?.sortValue
    if (!sort || !value) return items
    const dir = sort.direction === 'descending' ? -1 : 1
    return [...items].sort((a, b) => {
      const x = value(a)
      const y = value(b)
      return (x < y ? -1 : x > y ? 1 : 0) * dir
    })
  }, [items, columns, sort])

  const limit = visibleRows?.count ?? sorted.length
  const groups = grouping ? visibleGroups(sorted, grouping.key, limit, grouping.isCollapsed) : []
  const entries: (T | GroupHeader)[] = grouping
    ? groups.flatMap((group) => [{ id: `group:${group.id}`, [GROUP_HEADER]: grouping.header(group.id) }, ...group.items])
    : sorted.slice(0, limit)
  const onToggle = grouping?.onToggle
  const groupIds = new Map<Key, string>(groups.map((group) => [`group:${group.id}`, group.id]))
  const rowAction = onToggle && onRowAction ? (id: Key) => {
    const group = groupIds.get(id)
    if (group === undefined) onRowAction(id)
    else onToggle(group)
  } : onRowAction
  const cellClass = (c: DataColumn<T>) => (c.align === 'end' ? `${styles.cell} ${styles.end}` : styles.cell)
  return (
    <Table selectedKeys={selection?.selectedKeys ?? []} {...selection} disabledKeys={[...(selection?.disabledKeys ?? []), ...(onToggle ? [] : groupIds.keys())]} aria-label={label} sortDescriptor={sort} onSortChange={(next) => { setSort(next); onSortChange?.(next); visibleRows?.onSort() }} onRowAction={rowAction} className={styles.table}>
      <TableHeader columns={columns} className={styles.head}>
        {(c) => (
          <Column id={c.id} isRowHeader={c.isRowHeader} allowsSorting={!!c.sortValue} style={{ width: c.width }} className={cellClass(c)}>
            {({ sortDirection }) => (
              <>
                {c.label}
                {sortDirection && <span aria-hidden="true" className={sortDirection === 'ascending' ? styles.up : undefined}><Icon name="chevron-down" size={14} /></span>}
              </>
            )}
          </Column>
        )}
      </TableHeader>
      <TableBody items={entries} dependencies={[currentId, columns]}>
        {(entry) => !(GROUP_HEADER in entry) ? (
          <Row id={entry.id} columns={columns} textValue={rowText(entry)}
            className={entry.id === currentId ? `${styles.row} ${styles.current}` : styles.row}>
            {(c) => <Cell className={cellClass(c)}>{c.render(entry)}</Cell>}
          </Row>
        ) : (
          <Row id={entry.id} className={styles.groupRow}>
            <Cell colSpan={columns.length} className={styles.groupCell}>{entry[GROUP_HEADER]}</Cell>
          </Row>
        )}
      </TableBody>
    </Table>
  )
}
