import type { ReactNode } from 'react'
import { Collection, GridList, GridListItem, GridListSection, GridListHeader, type GridListProps, type Key } from 'react-aria-components'
import styles from './CardList.module.css'

type Props<T extends { id: Key }> = {
  label: string
  items: T[]
  textValue: (item: T) => string
  currentId?: Key | null
  onAction?: (id: Key) => void
  selection?: Pick<GridListProps<T>, 'selectionMode' | 'selectionBehavior' | 'selectedKeys' | 'onSelectionChange' | 'disabledKeys'>
  groups?: { id: string; header: ReactNode; items: T[] }[]
  /** 접는 묶음. 머리글 버튼에 Tab으로 닿도록 묶음마다 목록을 따로 그리며, 접힌 묶음은 items를 비워 넘긴다. */
  collapsible?: boolean
  children: (item: T) => ReactNode
}

function measureGroupHeader(element: HTMLDivElement | null) {
  if (!element) return
  const section = element.parentElement!
  const measure = () => section.style.setProperty('--group-header-height', `${element.getBoundingClientRect().height}px`)
  measure()
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
  observer?.observe(element)
  return () => observer?.disconnect()
}

/** 좁은 화면에서 표 대신 쓰기 위한 카드 목록. */
export default function CardList<T extends { id: Key }>({ label, items, textValue, currentId, onAction, children, selection, groups, collapsible = false }: Props<T>) {
  const renderItem = (item: T) => (
    <GridListItem id={item.id} textValue={textValue(item)}
      className={item.id === currentId ? `${styles.card} ${styles.current}` : styles.card}>
      {children(item)}
    </GridListItem>
  )
  if (groups && collapsible) return (
    <div className={styles.list}>
      {groups.map((group) => (
        <div key={group.id} className={`${styles.section} ${styles.fold}`}>
          <div ref={measureGroupHeader} className={styles.groupHeader}>{group.header}</div>
          {group.items.length > 0 && (
            <GridList selectedKeys={selection?.selectedKeys ?? []} {...selection} aria-label={`${label} ${group.id}`} onAction={onAction} className={styles.list}>
              <Collection items={group.items} dependencies={[currentId, children, textValue]}>{renderItem}</Collection>
            </GridList>
          )}
        </div>
      ))}
    </div>
  )
  return (
    <GridList selectedKeys={selection?.selectedKeys ?? []} {...selection} aria-label={label} onAction={onAction} className={styles.list}>
      {groups ? groups.map((group) => (
        <GridListSection className={styles.section} key={group.id} id={group.id}>
          {/* 머리글 클릭이 첫 거래로 포커스를 옮겨 Enter 동작을 실행하지 않게 한다. */}
          <GridListHeader ref={measureGroupHeader} onMouseDown={(event) => { event.preventDefault(); event.stopPropagation() }} className={styles.groupHeader}>{group.header}</GridListHeader>
          <Collection items={group.items} dependencies={[currentId, children, textValue]}>{renderItem}</Collection>
        </GridListSection>
      )) : <Collection items={items} dependencies={[currentId, children, textValue]}>{renderItem}</Collection>}
    </GridList>
  )
}
