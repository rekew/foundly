import { Link } from 'react-router'

import { WifiOff } from 'lucide-react'

import { Button } from '../../components/ui/Button'
import { buttonClasses } from '../../components/ui/styles'

/**
 * Shown when a page needs data that isn't available offline: either the
 * /offline route, or any page whose request failed while offline.
 */
export function OfflineNotice({ onRetry }) {
  return (
    <section
      className="mx-auto flex max-w-lg flex-col items-center rounded-2xl border border-amber-200 bg-amber-50 px-6 py-12 text-center"
      aria-labelledby="offline-title"
    >
      <span className="mb-4 rounded-full bg-amber-100 p-3 text-amber-700">
        <WifiOff className="size-6" aria-hidden />
      </span>
      <h1 id="offline-title" className="text-xl font-semibold text-amber-950">
        You&apos;re offline
      </h1>
      <p className="mt-2 text-sm text-amber-900">
        This page needs a connection and isn&apos;t saved on this device yet.
        Found items and pages you&apos;ve opened before still work offline.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Link to="/" className={buttonClasses()}>
          Browse saved items
        </Link>
      </div>
    </section>
  )
}
