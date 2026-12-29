/**
 * 저장된 앱 파일을 버리고 최신 버전을 다시 받는다. 일반 새로고침은 서비스 워커가 저장한 파일을 그대로 써서,
 * 잘못 저장된 CSS가 고쳐지지 않는다. 로그인 쿠키와 localStorage는 건드리지 않는다.
 * 서버에 연결되지 않으면 저장된 파일을 둔 채 실패한다. 먼저 지우면 앱을 열 수 없게 된다.
 */
export async function refreshApp() {
  // sw.js는 precache에 없어 서비스 워커를 거쳐도 서버에서 받는다. 다른 페이지가 대신 오면 형식이 다르다.
  const response = await fetch(`/sw.js?check=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!response.ok || !response.headers.get('content-type')?.includes('javascript')) throw new Error('앱 파일을 받을 수 없다')

  // 여기부터는 일부가 실패해도 남은 정리와 새로고침을 이어 간다. 지원하지 않는 환경에는 두 API가 없다.
  try {
    const registrations = await navigator.serviceWorker?.getRegistrations() ?? []
    await Promise.allSettled(registrations.map((registration) => registration.unregister()))
  } catch { /* 계속 진행한다 */ }
  try {
    const names = await window.caches?.keys() ?? []
    await Promise.allSettled(names.map((name) => window.caches.delete(name)))
  } catch { /* 계속 진행한다 */ }
  window.location.reload()
}
