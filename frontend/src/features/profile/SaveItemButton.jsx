import { Link, useLocation } from 'react-router'

import { Bookmark } from 'lucide-react'
import { toast } from 'sonner'

import { getErrorMessage } from '../../utils/errors'
import { useCurrentUser } from '../auth/queries'
import { useSavedItemIds, useSavedItemMutations } from './queries'

const base =
  'inline-flex items-center justify-center gap-1.5 rounded-full border text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-500'

/**
 * Bookmark toggle for a found item. Guests get a link to log in instead.
 * `variant="icon"` is the compact round button used on item cards.
 */
export function SaveItemButton({ item, variant = 'full', className = '' }) {
  const { user } = useCurrentUser()
  const location = useLocation()
  const { isSaved } = useSavedItemIds()
  const { save, unsave } = useSavedItemMutations()
  const saved = isSaved(item.id)
  const size = variant === 'icon' ? 'size-9' : 'h-9 px-3'

  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return (
      <Link
        to={`/login?next=${next}`}
        className={`${base} ${size} border-line bg-white/90 text-muted hover:text-ink ${className}`}
        aria-label="Log in to save this item"
        title="Log in to save this item"
      >
        <Bookmark className="size-4" aria-hidden />
        {variant !== 'icon' && 'Save'}
      </Link>
    )
  }

  const toggle = () => {
    const options = {
      onError: (error) => toast.error(getErrorMessage(error)),
    }
    if (saved) {
      unsave.mutate(item.id, {
        ...options,
        onSuccess: () => toast.success('Removed from saved items'),
      })
    } else {
      save.mutate(
        { item },
        { ...options, onSuccess: () => toast.success('Saved to your profile') },
      )
    }
  }

  const label = saved ? 'Remove from saved items' : 'Save item'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`${base} ${size} ${
        saved
          ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'
          : 'border-line bg-white/90 text-muted hover:text-ink'
      } ${className}`}
    >
      <Bookmark
        className="size-4"
        fill={saved ? 'currentColor' : 'none'}
        aria-hidden
      />
      {variant !== 'icon' && (saved ? 'Saved' : 'Save')}
    </button>
  )
}
