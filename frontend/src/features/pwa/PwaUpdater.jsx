import { useEffect } from 'react'

import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

const UPDATE_CHECK_MS = 60 * 60 * 1000

/**
 * Registers the service worker and tells the user when the app can work
 * offline, or when a new version is ready (they choose when to reload).
 */
export function PwaUpdater() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Long-lived tabs check for a new version every hour.
      if (registration) {
        setInterval(() => registration.update(), UPDATE_CHECK_MS)
      }
    },
  })

  useEffect(() => {
    if (!offlineReady) return
    toast.success('Foundly is ready to work offline')
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of Foundly is available', {
      duration: Infinity,
      action: { label: 'Reload', onClick: () => updateServiceWorker(true) },
      onDismiss: () => setNeedRefresh(false),
    })
  }, [needRefresh, setNeedRefresh, updateServiceWorker])

  return null
}
