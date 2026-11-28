// Tests don't run a service worker; this stands in for the PWA plugin's
// virtual module. Tests that care can vi.mock it with their own values.
import { useState } from 'react'

export function useRegisterSW() {
  const needRefresh = useState(false)
  const offlineReady = useState(false)
  return { needRefresh, offlineReady, updateServiceWorker: async () => {} }
}
