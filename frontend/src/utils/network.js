/** True when a request failed because there's no connection. */
export function isOfflineError(error) {
  return (
    error?.code === 'NETWORK_ERROR' &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  )
}
