import { useState, type FormEvent } from 'react'
import FileDropZone, { FilePickerButton } from '../common/FileDropZone'
import { NARROW, useMediaQuery } from '../common/useMediaQuery'
import Icon from '../common/Icon'
import ui from '../common/ui.module.css'
import { ACCEPTED_UPLOAD_FILE_TYPES, uploadErrorMessage, validateUploadFile, type ImportResult } from './importsApi'
import styles from './UploadForm.module.css'
import { useUpload } from './useUpload'

type Props = { onDone?: (result: ImportResult) => void }

export default function UploadForm({ onDone }: Props) {
  const upload = useUpload()
  const [file, setFile] = useState<File | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const mobile = useMediaQuery(NARROW)

  function choose(next: File | null | undefined) {
    if (upload.isPending) return
    upload.reset()
    if (!next) return
    const problem = validateUploadFile(next)
    setClientError(problem)
    setFile(problem ? null : next)
  }

  function clearFile() {
    setFile(null)
    setClientError(null)
    upload.reset()
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!file || upload.isPending) return
    upload.mutate(file, { onSuccess: (result) => onDone?.(result) })
  }

  const error = clientError ?? (upload.isError ? uploadErrorMessage(upload.error) : null)
  const result = upload.data

  return (
    <form className={ui.stack} onSubmit={onSubmit}>
      <FileDropZone className={styles.drop} label="엑셀 파일 업로드" onFile={choose}>
        <span className={styles.dropIcon}><Icon name="sheet-upload" size={32} /></span>
        <span className={styles.dropTitle}>{mobile
          ? '파일 선택 버튼을 눌러 엑셀 파일을 선택하세요'
          : '파일을 끌어다 놓거나 파일 선택 버튼을 누르세요'}</span>
        <span className={ui.muted}>.xlsx · 한 번에 최대 3개월치 · 512KB 이하 · 원본 파일과 개인정보 시트는 저장하지 않아요</span>
        <FilePickerButton accept={ACCEPTED_UPLOAD_FILE_TYPES} onFile={choose} className={`${ui.button} ${styles.choose}`} isDisabled={upload.isPending}>
          파일 선택
        </FilePickerButton>
        {file && (
          <span className={styles.fileChip}>
            <Icon name="sheet-upload" size={18} />
            <span className={styles.fileName}>{file.name}</span>
            <span>{Math.ceil(file.size / 1024)} KB</span>
            <button type="button" className={styles.clear} onClick={clearFile} disabled={upload.isPending}>
              <Icon name="x" size={18} /><span>선택 취소</span>
            </button>
          </span>
        )}
      </FileDropZone>
      <p role="status" aria-label="선택한 파일" className={ui.srOnly}>{file ? `${file.name} 파일을 선택했어요.` : ''}</p>
      <div className={styles.actions}>
        <button type="submit" className={`${ui.button} ${ui.primary} ${ui.cta}`} disabled={!file}
          aria-disabled={upload.isPending} data-pending={upload.isPending || undefined}>
          <Icon name="upload" size={18} />{upload.isPending ? '올리는 중' : '업로드'}
        </button>
      </div>
      {error && <p role="alert" className={ui.alert}>{error}</p>}
      {result && (
        <div role="status" className={styles.result}>
          <p className={styles.resultTitle}>업로드가 끝났어요.</p>
          <dl className={styles.counts}>
            <div><dt>전체</dt><dd>{result.totalRows}건</dd></div>
            <div><dt>신규</dt><dd>{result.createdRows}건</dd></div>
            <div><dt>갱신</dt><dd>{result.updatedRows}건</dd></div>
            <div><dt>변경 없음</dt><dd>{result.unchangedRows}건</dd></div>
          </dl>
        </div>
      )}
    </form>
  )
}
