import { OfflineNotice } from '../features/pwa/OfflineNotice'

/** Dedicated offline page (`/offline`). */
export function OfflinePage() {
  return <OfflineNotice onRetry={() => window.location.reload()} />
}
