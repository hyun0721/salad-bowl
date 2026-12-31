import { useMutation, useQueryClient } from '@tanstack/react-query'
import { importsApi } from './importsApi'

/** 업로드 후 커버리지·이력·거래 목록·그룹 합계를 새로 가져오게 한다. */
export function useUpload() {
  const client = useQueryClient()
  return useMutation({
    mutationKey: ['upload'],
    mutationFn: importsApi.upload,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['coverage'] })
      void client.invalidateQueries({ queryKey: ['imports'] })
      void client.invalidateQueries({ queryKey: ['transactions'] })
      void client.invalidateQueries({ queryKey: ['categories'] })
      void client.invalidateQueries({ queryKey: ['tags'] })
      void client.invalidateQueries({ queryKey: ['summary'] })
    },
  })
}
