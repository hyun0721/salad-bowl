import { useEffect, useRef, useState } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import { useAmountMask } from '../common/AmountMask'
import BottomSheet from '../common/BottomSheet'
import Icon from '../common/Icon'
import { ResponsiveOverlay } from '../common/ResponsiveOverlay'
import SegmentedControl from '../common/SegmentedControl'
import Switch from '../common/Switch'
import { applyTheme, readTheme, type ThemeChoice } from '../common/theme'
import ui from '../common/ui.module.css'
import styles from './AppLayout.module.css'
import { refreshApp } from './refreshApp'

function AppRefresh() {
  const [status, setStatus] = useState<'idle' | 'pending' | 'failed'>('idle')
  const request = useRef<AbortController>(undefined)
  // 창을 닫은 뒤 늦게 새로고침되어 작성 중인 입력을 잃지 않게 한다.
  useEffect(() => () => request.current?.abort(), [])
  const refresh = () => {
    setStatus('pending')
    request.current = new AbortController()
    // 성공하면 화면이 새로 열리므로 '받는 중'을 되돌리지 않는다.
    refreshApp(request.current.signal).catch(() => setStatus('failed'))
  }
  return <>
    <div className={`${styles.settingsRow} ${styles.appRefresh}`}>
      <div>
        <div>앱 새로고침</div>
        <p className={ui.muted}>화면이 이상하면 최신 버전을 다시 받아요</p>
      </div>
      <Button className={ui.button} isPending={status === 'pending'} onPress={refresh}><Icon name="refresh-cw" size={18} />{status === 'pending' ? '받는 중' : '새로고침'}</Button>
    </div>
    {status === 'failed' && <p role="alert" className={ui.alert}>서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p>}
  </>
}

function SettingsContent() {
  const { hidden, setHidden } = useAmountMask()
  const [theme, setTheme] = useState(readTheme)
  return <div className={styles.settingsContent}>
    <div className={styles.settingsRow}>
      <span aria-hidden="true">화면 모드</span>
      <SegmentedControl label="화면 모드" selectedKey={theme} onSelectionChange={(key) => { setTheme(key as ThemeChoice); applyTheme(key as ThemeChoice) }}
        items={[{ id: 'system', label: '시스템' }, { id: 'light', label: '라이트' }, { id: 'dark', label: '다크' }]} />
    </div>
    <h3>금액 숨기기</h3>
    <Switch isSelected={hidden.INCOME} onChange={(value) => setHidden('INCOME', value)}>수입 금액 숨기기</Switch>
    <Switch isSelected={hidden.EXPENSE} onChange={(value) => setHidden('EXPENSE', value)}>지출 금액 숨기기</Switch>
    <Switch isSelected={hidden.TRANSFER} onChange={(value) => setHidden('TRANSFER', value)}>이체 금액 숨기기</Switch>
    <AppRefresh />
  </div>
}

export default function AmountSettings({ narrow }: { narrow: boolean }) {
  return narrow ? <BottomSheet title="설정" triggerLabel="설정" triggerIcon="settings">
    {() => <SettingsContent />}
  </BottomSheet> : <DialogTrigger>
    <Button className={`${styles.logout} ${styles.settingsTrigger}`} aria-label="설정"><Icon name="settings" size={18} />설정</Button>
    <ResponsiveOverlay mobile={false} title="설정"><SettingsContent /></ResponsiveOverlay>
  </DialogTrigger>
}
