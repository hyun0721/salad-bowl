import { useIsMutating } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { menuLabel } from '../app/menu'
import EmptyState from '../common/EmptyState'
import Icon from '../common/Icon'
import Dialog from '../common/Dialog'
import { NARROW, useMediaQuery } from '../common/useMediaQuery'
import PageHeader from '../common/PageHeader'
import Skeleton, { SkeletonRegion } from '../common/Skeleton'
import ui from '../common/ui.module.css'
import { usePageTitle } from '../common/usePageTitle'
import CreateGroupForm from './CreateGroupForm'
import GroupDetailSection from './GroupDetailSection'
import { useGroups } from './GroupProvider'
import styles from './GroupsPage.module.css'

export default function GroupsPage() {
  const narrow = useMediaQuery(NARROW)
  const title = menuLabel('/groups')
  usePageTitle(title)
  const { groups, selectedGroupId, selectGroup, isLoading, isError, retry } = useGroups()
  const [creating, setCreating] = useState(false)
  const addRef = useRef<HTMLButtonElement>(null)
  const createPending = useIsMutating({ mutationKey: ['groups', 'create'] }) > 0

  const addButton = (
    <button ref={addRef} type="button" className={`${ui.button} ${ui.primary}`} aria-label="그룹 추가"
      onClick={() => setCreating(true)}><Icon name="plus" />추가</button>
  )

  return (
    <>
      <PageHeader title={title} action={narrow ? undefined : addButton} />
      <div className={styles.layout}>
        <section aria-labelledby="my-groups-title" className={ui.card}>
          {narrow ? <div className={styles.cardHeader}><h2 id="my-groups-title">내 그룹</h2>{addButton}</div>
            : <h2 id="my-groups-title">내 그룹</h2>}
          {isLoading && <SkeletonRegion><ul className={styles.groupList}>
            {[0, 1, 2].map((i) => <li key={i} className={styles.groupButton}><Skeleton width="60%" height="1lh" /><Skeleton width="35%" height="1lh" /></li>)}
          </ul></SkeletonRegion>}
          {isError && (
            <div className={styles.actionRow}>
              <p role="alert" className={ui.alert}>그룹을 불러오지 못했어요.</p>
              <button type="button" className={ui.button} onClick={retry}><Icon name="refresh-cw" size={18} />다시 시도</button>
            </div>
          )}
          {/* 그룹이 생기면 이 버튼은 사라지므로, 창이 닫힐 때 포커스가 늘 있는 추가 버튼으로 돌아가게 한다. */}
          {!isLoading && !isError && groups.length === 0 && (
            <EmptyState icon="users" title="아직 속한 그룹이 없어요." description="그룹을 만들거나 받은 초대 링크를 열어 합류하세요."
              action={<button type="button" className={ui.button} onClick={() => { addRef.current?.focus(); setCreating(true) }}>그룹 만들기</button>} />
          )}
          {groups.length > 0 && (
            <ul className={styles.groupList}>
              {groups.map((g) => (
                <li key={g.groupId}>
                  <button type="button" aria-pressed={g.groupId === selectedGroupId} className={styles.groupButton}
                    onClick={() => selectGroup(g.groupId)}>
                    <span className={styles.groupName}>{g.name}</span>
                    <span className={ui.muted}>{g.myRole === 'ADMIN' ? '관리자' : '멤버'} · {g.memberCount}/6명</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {selectedGroupId !== null && <GroupDetailSection key={selectedGroupId} groupId={selectedGroupId} />}
      </div>

      {creating && (
        <Dialog title="새 그룹 만들기" onClose={() => setCreating(false)} closeDisabled={createPending}>
          <CreateGroupForm onCreated={() => setCreating(false)} />
        </Dialog>
      )}
    </>
  )
}
