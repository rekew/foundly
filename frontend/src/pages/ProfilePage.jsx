import { Link } from 'react-router'

import {
  Bookmark,
  HandHeart,
  LayoutGrid,
  PackageSearch,
  Rows3,
  SearchCheck,
} from 'lucide-react'
import { toast } from 'sonner'

import { FormField } from '@/components/common/FormField'
import { LoadingState } from '@/components/common/LoadingState'
import { buttonVariants } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { usePreferences } from '../features/preferences/usePreferences'
import {
  useProfile,
  useSavedItemMutations,
  useSavedItems,
} from '../features/profile/queries'
import { SavedItemRow } from '../features/profile/SavedItemRow'
import { PAGE_SIZES } from '../store'
import { getErrorMessage } from '../utils/errors'
import { formatDate } from '../utils/format'

function Panel({ title, action, children }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function StatTile({ to, icon: Icon, label, value, detail }) {
  return (
    <Link
      to={to}
      className="flex items-start gap-3 rounded-xl border border-line bg-white p-4 hover:border-brand-200 hover:bg-brand-50/40"
    >
      <span className="rounded-lg bg-brand-50 p-2 text-brand-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <span>
        <span
          className="block text-2xl font-semibold"
          aria-label={`${label}: ${value}`}
        >
          {value}
        </span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </Link>
  )
}

function AccountPanel() {
  const profile = useProfile()
  if (profile.isLoading) return <LoadingState />
  if (profile.isError) {
    return <ErrorState error={profile.error} onRetry={profile.retry} />
  }
  const { email, member_since: since, stats } = profile.data
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <span
          className="flex size-14 items-center justify-center rounded-full bg-brand-600 text-xl font-semibold text-white"
          aria-hidden
        >
          {email[0].toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {email}
          </h1>
          <p className="text-sm text-muted">Member since {formatDate(since)}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          to="/dashboard"
          icon={HandHeart}
          label="Items found"
          value={stats.items_found}
          detail={`${stats.items_returned} returned to owners`}
        />
        <StatTile
          to="/dashboard?tab=claims"
          icon={SearchCheck}
          label="Claims sent"
          value={stats.claims_sent}
          detail={`${stats.claims_approved} approved · ${stats.claims_pending} pending`}
        />
        <StatTile
          to="/reports"
          icon={PackageSearch}
          label="Lost reports"
          value={
            stats.reports_searching +
            stats.reports_claimed +
            stats.reports_recovered +
            stats.reports_closed
          }
          detail={`${stats.reports_recovered} recovered · ${stats.reports_searching + stats.reports_claimed} active`}
        />
        <StatTile
          to="#saved"
          icon={Bookmark}
          label="Saved items"
          value={stats.saved_items}
          detail="Bookmarked to check later"
        />
      </div>
    </div>
  )
}

function PreferencesPanel() {
  const { preferences, update, isSaving } = usePreferences()
  const change = (patch) =>
    update(patch).then(
      () => toast.success('Preferences saved to your account'),
      (error) => toast.error(getErrorMessage(error)),
    )

  return (
    <Panel
      title="Preferences"
      action={
        <span className="text-xs text-muted" role="status">
          {isSaving ? 'Saving…' : 'Synced to your account'}
        </span>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Items per page">
          {(a11y) => (
            <NativeSelect
              {...a11y}
              value={preferences.pageSize}
              onChange={(e) => change({ pageSize: Number(e.target.value) })}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Card layout</legend>
          <div className="flex gap-2">
            {[
              { value: 'comfortable', label: 'Detailed', icon: Rows3 },
              { value: 'compact', label: 'Compact', icon: LayoutGrid },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={preferences.cardDensity === value}
                onClick={() => change({ cardDensity: value })}
                className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border text-sm ${
                  preferences.cardDensity === value
                    ? 'border-brand-600 bg-brand-50 font-medium text-brand-700'
                    : 'border-line text-muted hover:text-ink'
                }`}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="mt-4 text-xs text-muted">
        Used when you browse found items, on any device you sign in on.
      </p>
    </Panel>
  )
}

function SavedItemsPanel() {
  const saved = useSavedItems()
  const { save, unsave } = useSavedItemMutations()

  const saveNote = (item, note) =>
    save.mutateAsync({ item, note }).then(
      () => {
        toast.success('Note saved')
        return true
      },
      (error) => {
        toast.error(getErrorMessage(error))
        return false
      },
    )

  const remove = (item) =>
    unsave.mutate(item.id, {
      onSuccess: () => toast.success('Removed from saved items'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })

  return (
    <section id="saved" className="scroll-mt-24">
      <Panel title="Saved items">
        {saved.isLoading ? (
          <LoadingState />
        ) : saved.isError ? (
          <ErrorState error={saved.error} onRetry={saved.retry} />
        ) : saved.isEmpty ? (
          <EmptyState
            icon={Bookmark}
            title="Nothing saved yet"
            action={
              <Link to="/items" className={buttonVariants()}>
                Browse found items
              </Link>
            }
          >
            Use the bookmark on any found item to keep it here, with a private
            note.
          </EmptyState>
        ) : (
          <ul className="-mx-4 divide-y divide-line">
            {saved.data.map((entry) => (
              <SavedItemRow
                key={entry.item.id}
                saved={entry}
                busy={
                  save.isPending && save.variables?.item.id === entry.item.id
                }
                onSaveNote={(note) => saveNote(entry.item, note)}
                onRemove={() => remove(entry.item)}
              />
            ))}
          </ul>
        )}
      </Panel>
    </section>
  )
}

export function ProfilePage() {
  return (
    <div className="space-y-6">
      <AccountPanel />
      <PreferencesPanel />
      <SavedItemsPanel />
    </div>
  )
}
