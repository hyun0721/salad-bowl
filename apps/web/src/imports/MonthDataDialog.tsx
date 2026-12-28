import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import Checkbox from '../common/Checkbox'
import Dialog from '../common/Dialog'
import Icon from '../common/Icon'
import TextField from '../common/TextField'
import { errorMessage } from '../common/errorMessage'
import { formatMonthLabel } from '../common/format'
import ui from '../common/ui.module.css'
import UploadForm from './UploadForm'
import type { CoverageMonth } from './coverageApi'
import type { ImportResult } from './importsApi'
import styles from './MonthDataDialog.module.css'
import { useDeleteMonth } from './useDeleteMonth'

type Props = { coverage: CoverageMonth; onClose: () => void; onDeleted: (message: string) => void; onUploaded?: (result: ImportResult) => void }
type Step = 'summary' | 'upload' | 'confirm'

/** 등록된 달의 건수, 다시 업로드, 영구 삭제. 삭제는 월(YYYY-MM)을 똑같이 입력해야 켜진다. */
export default function MonthDataDialog({ coverage, onClose, onDeleted, onUploaded }: Props) {
  const { month, importedCount, manualCount } = coverage
  const label = formatMonthLabel(month)
  const [step, setStep] = useState<Step>('summary')
  const [includeManual, setIncludeManual] = useState(false)
  const [typed, setTyped] = useState('')
  const introRef = useRef<HTMLParagraphElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const previousStep = useRef(step)
  useEffect(() => {
    // 누른 버튼이 사라지면 포커스가 '닫기'로 간다. 새 단계의 안내, 취소했으면 삭제 버튼으로 옮긴다.
    if (previousStep.current === step) return
    previousStep.current = step
    ;(step === 'summary' ? deleteRef : introRef).current?.focus()
  }, [step])
  const remove = useDeleteMonth()
  const uploading = useIsMutating({ mutationKey: ['upload'] }) > 0
  const target = includeManual ? `거래 ${(importedCount + manualCount).toLocaleString('ko-KR')}건` : `업로드한 거래 ${importedCount.toLocaleString('ko-KR')}건`

  function cancelConfirm() {
    setTyped('')
    setIncludeManual(false)
    remove.reset()
    setStep('summary')
  }

  function confirmDelete() {
    remove.mutate({ month, includeManual }, {
      onSuccess: (result) => onDeleted(`${label} 거래 ${result.deletedImported + result.deletedManual}건을 삭제했어요.`),
    })
  }

  return (
    <Dialog title={`${label} 데이터`} onClose={onClose} closeDisabled={uploading || remove.isPending} footer={step === 'confirm' ? (
        <div className={ui.confirmActions}>
          <button type="button" className={ui.button} disabled={remove.isPending}
            onClick={cancelConfirm}>취소</button>
          <button type="button" className={`${ui.button} ${ui.dangerFill} ${ui.cta}`}
            disabled={typed !== month || uploading || remove.isPending}
            onClick={confirmDelete}>삭제</button>
        </div>
      ) : undefined}>
      {step === 'summary' && (
        <div className={ui.stack}>
          <dl className={styles.totals}>
            <div><dt>업로드한 거래</dt><dd>{importedCount.toLocaleString('ko-KR')}건</dd></div>
            {manualCount > 0 && <div><dt>직접 추가한 거래</dt><dd>{manualCount.toLocaleString('ko-KR')}건</dd></div>}
          </dl>
          {uploading && <p className={ui.status}>업로드가 끝난 뒤 삭제할 수 있어요.</p>}
          <div className={styles.actions}>
            <button type="button" className={`${ui.button} ${ui.primary} ${ui.cta}`} onClick={() => setStep('upload')}>다시 업로드</button>
            <button ref={deleteRef} type="button" className={`${ui.button} ${ui.quiet}`} disabled={uploading}
              onClick={() => setStep('confirm')}><Icon name="trash" size={18} />이 달 데이터 삭제</button>
          </div>
        </div>
      )}

      {step === 'upload' && (
        <>
          <p ref={introRef} tabIndex={-1} className={ui.status}>뱅크샐러드에서 내려받은 엑셀(.xlsx)을 올려 주세요. 여러 달이 들어 있어도 거래 일자에 맞게 반영돼요.</p>
          <UploadForm onDone={onUploaded} />
        </>
      )}

      {step === 'confirm' && (
        <div className={ui.stack}>
          <p ref={introRef} tabIndex={-1}>
            {target}을 영구 삭제해요. 바꾼 카테고리·메모·숨김과 수정 이력도 함께 사라져요.
            같은 엑셀을 다시 올리면 거래는 돌아오지만 수정한 내용은 돌아오지 않아요.
          </p>
          {manualCount > 0 && (
            <Checkbox isSelected={includeManual} isDisabled={remove.isPending} onChange={setIncludeManual}>
              직접 추가한 거래 {manualCount}건도 함께 삭제
            </Checkbox>
          )}
          <TextField label={`삭제하려면 ${month}를 입력하세요`} value={typed} onChange={setTyped}
            autoComplete="off" isDisabled={remove.isPending} />
          {uploading && <p className={ui.status}>업로드가 끝난 뒤 삭제할 수 있어요.</p>}
          {remove.isError && <p role="alert" className={ui.alert}>{errorMessage(remove.error)}</p>}
        </div>
      )}
    </Dialog>
  )
}
