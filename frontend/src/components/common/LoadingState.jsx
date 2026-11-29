import { Spinner } from '@/components/ui/spinner'

/** Full-width loading placeholder for a page or panel. */
export function LoadingState({ label = 'Loading…' }) {
  return (
    <div
      className="flex items-center justify-center gap-2 py-16 text-muted"
      role="status"
    >
      <Spinner className="size-5" aria-hidden="true" role={undefined} />
      <span className="text-sm">{label}</span>
    </div>
  )
}
