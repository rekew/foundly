import { useEffect, useRef } from 'react'

import { WifiOff } from 'lucide-react'
import { toast } from 'sonner'

import { useOnlineStatus } from '../../hooks/useOnlineStatus'

/**
 * Online/offline indicator: a banner while offline, and a toast when the
 * connection comes back. TanStack Query refetches stale data on reconnect.
 */
export function ConnectionStatus() {
  const online = useOnlineStatus()
  const wasOffline = useRef(!online)

  useEffect(() => {
    if (!online) {
      wasOffline.current = true
    } else if (wasOffline.current) {
      wasOffline.current = false
      toast.success('Back online')
    }
  }, [online])

  if (online) return null
  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50 text-amber-900"
    >
      <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-sm">
        <WifiOff className="size-4 shrink-0" aria-hidden />
        <span>
          <strong className="font-semibold">You&apos;re offline.</strong>{' '}
          Showing saved pages and items. Changes need a connection.
        </span>
      </p>
    </div>
  )
}
