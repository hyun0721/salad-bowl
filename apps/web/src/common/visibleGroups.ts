/** 정렬된 항목을 이어진 묶음으로 나눠 앞에서 limit건까지 담는다. 접힌 묶음은 머리글만 남기고 limit에 세지 않는다. */
export function visibleGroups<T>(items: T[], key: (item: T) => string, limit: number, isCollapsed: (id: string) => boolean = () => false) {
  const groups: { id: string; items: T[] }[] = []
  let count = 0
  for (const item of items) {
    const id = key(item)
    const collapsed = isCollapsed(id)
    if (!collapsed && count === limit) break
    if (groups.at(-1)?.id !== id) groups.push({ id, items: [] })
    if (collapsed) continue
    groups.at(-1)!.items.push(item)
    count++
  }
  return groups
}
