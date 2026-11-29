import { useEffect } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'

import {
  ArrowRight,
  ClipboardCheck,
  HandHeart,
  PackageSearch,
  Plus,
  SearchCheck,
  X,
} from 'lucide-react'

import { LoadingState } from '@/components/common/LoadingState'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { ClaimStatusBadge } from '../features/claims/ClaimStatusBadge'
import { useMyClaims } from '../features/claims/queries'
import {
  CategoryBreakdown,
  ClaimStatusBreakdown,
  MonthlyBreakdown,
  Panel,
} from '../features/dashboard/Breakdowns'
import { CATEGORY_VALUES, getCategory } from '../features/items/categories'
import { ItemCard } from '../features/items/ItemCard'
import { ItemImage } from '../features/items/ItemImage'
import { useMyItems } from '../features/items/queries'
import { useDashboard } from '../features/profile/queries'
import { formatDate, formatDateTime } from '../utils/format'

const TABS = [
  { value: 'found', label: 'Items I found' },
  { value: 'claims', label: 'My claims' },
]
const ITEM_STATUSES = ['open', 'returned']
const CLAIM_STATUSES = ['pending', 'approved', 'rejected']
const STATUS_LABELS = {
  open: 'Open',
  returned: 'Returned',
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Not approved',
}

/** Dashboard URL for a list view; `#records` scrolls to the list. */
function recordsUrl({ tab = 'found', ...filters } = {}) {
  const params = new URLSearchParams()
  if (tab !== 'found') params.set('tab', tab)
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value)
  }
  const query = params.toString()
  return `/dashboard${query ? `?${query}` : ''}#records`
}

/** Read tab and filters from the URL, ignoring values that don't apply. */
function useRecordFilters() {
  const [searchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'claims' ? 'claims' : 'found'
  const allowed = tab === 'found' ? ITEM_STATUSES : CLAIM_STATUSES
  const status = allowed.includes(searchParams.get('status'))
    ? searchParams.get('status')
    : undefined
  const category =
    tab === 'found' && CATEGORY_VALUES.includes(searchParams.get('category'))
      ? searchParams.get('category')
      : undefined
  return { tab, status, category }
}

/** Scroll to `#id` targets on in-page links (the router doesn't). */
function useScrollToHash() {
  const { hash, key } = useLocation()
  useEffect(() => {
    if (!hash) return
    document
      .getElementById(hash.slice(1))
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [hash, key])
}

function StatTile({ to, icon: Icon, label, value, detail }) {
  return (
    <Link
      to={to}
      className="group flex items-start gap-3 rounded-xl border border-line bg-white p-4 hover:border-brand-200 hover:bg-brand-50/40"
    >
      <span className="rounded-lg bg-brand-50 p-2 text-brand-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-2xl font-semibold tabular-nums">
          {value}
        </span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
      <ArrowRight
        className="size-4 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </Link>
  )
}

function StatTiles({ stats, reviewCount }) {
  const rate =
    stats.return_rate == null ? null : Math.round(stats.return_rate * 100)
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatTile
        to={recordsUrl()}
        icon={HandHeart}
        label="Items found"
        value={stats.items_found}
        detail={
          rate == null
            ? 'Report something you found'
            : `${stats.items_returned} returned · ${rate}% return rate`
        }
      />
      <StatTile
        to="/dashboard#to-review"
        icon={ClipboardCheck}
        label="Claims to review"
        value={stats.claims_to_review}
        detail={
          stats.claims_to_review === 0
            ? 'Nothing waiting for you'
            : `On ${reviewCount} ${reviewCount === 1 ? 'item' : 'items'}`
        }
      />
      <StatTile
        to={recordsUrl({ tab: 'claims' })}
        icon={PackageSearch}
        label="My claims"
        value={stats.claims_sent}
        detail={`${stats.claims_approved} approved · ${stats.claims_pending} pending`}
      />
      <StatTile
        to="/reports"
        icon={SearchCheck}
        label="Active lost item reports"
        value={stats.active_reports}
        detail="Still searching or claimed"
      />
    </div>
  )
}

function ToReview({ items }) {
  return (
    <section
      id="to-review"
      className="scroll-mt-20 rounded-2xl border border-line bg-white p-5"
    >
      <h2 className="font-semibold">Waiting for your review</h2>
      <p className="text-sm text-muted">
        People who say they own something you found. Oldest first.
      </p>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          No pending claims on your items.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((item) => (
            <li key={item.item_id}>
              <Link
                to={`/items/${item.item_id}`}
                className="flex items-center justify-between gap-3 py-3 hover:text-brand-700"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {item.title}
                  </span>
                  <span className="block text-sm text-muted">
                    {item.pending_claims} pending{' '}
                    {item.pending_claims === 1 ? 'claim' : 'claims'} · since{' '}
                    {formatDateTime(item.oldest_claim_at)}
                  </span>
                </span>
                <span
                  className={buttonVariants({
                    variant: 'outline',
                    size: 'sm',
                  })}
                >
                  Review
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Overview() {
  const dashboard = useDashboard()
  if (dashboard.isLoading) return <LoadingState />
  if (dashboard.isError) {
    return <ErrorState error={dashboard.error} onRetry={dashboard.retry} />
  }
  if (!dashboard.data) return null
  const d = dashboard.data
  return (
    <div className="space-y-6">
      <StatTiles stats={d.stats} reviewCount={d.to_review.length} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Found items by category"
          description="Select a category to see those items."
        >
          <CategoryBreakdown
            rows={d.found_by_category}
            linkFor={(category) => recordsUrl({ category })}
          />
        </Panel>
        <Panel
          title="My claims by status"
          description="Select a status to see those claims."
        >
          <ClaimStatusBreakdown
            rows={d.my_claims_by_status}
            linkFor={(status) => recordsUrl({ tab: 'claims', status })}
          />
        </Panel>
        <Panel
          title="Items found per month"
          description="By the date found, last 6 months."
        >
          <MonthlyBreakdown rows={d.found_by_month} />
        </Panel>
      </div>
      <ToReview items={d.to_review} />
    </div>
  )
}

function FilterChip({ label, clearTo }) {
  return (
    <Link
      to={clearTo}
      className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-700 hover:bg-brand-200"
      aria-label={`Remove filter: ${label}`}
    >
      {label}
      <X className="size-3.5" aria-hidden />
    </Link>
  )
}

function StatusFilter({ tab, current, statuses, category }) {
  return (
    <div
      className="flex flex-wrap gap-1"
      role="group"
      aria-label="Filter by status"
    >
      {[undefined, ...statuses].map((status) => {
        const active = current === status
        return (
          <Link
            key={status ?? 'all'}
            to={recordsUrl({ tab, status, category })}
            aria-current={active ? 'true' : undefined}
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              active
                ? 'bg-brand-600 text-white'
                : 'bg-black/5 text-muted hover:text-ink'
            }`}
          >
            {status ? STATUS_LABELS[status] : 'All'}
          </Link>
        )
      })}
    </div>
  )
}

function FoundItems({ status, category }) {
  const items = useMyItems({ status, category })
  if (items.isLoading) return <LoadingState />
  if (items.isError)
    return <ErrorState error={items.error} onRetry={items.retry} />
  if (items.isEmpty) {
    if (status || category) {
      return (
        <EmptyState icon={HandHeart} title="No items match these filters">
          <Link to={recordsUrl()} className="text-brand-700 hover:underline">
            Show all items I found
          </Link>
        </EmptyState>
      )
    }
    return (
      <EmptyState
        icon={HandHeart}
        title="You haven't reported anything yet"
        action={
          <Link to="/items/new" className={buttonVariants()}>
            <Plus className="size-4" aria-hidden /> Report found item
          </Link>
        }
      >
        Found something that isn't yours? Post it here so the owner can find it.
      </EmptyState>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {items.data.total} {items.data.total === 1 ? 'item' : 'items'}
      </p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.data.items.map((item) => (
          <ItemCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  )
}

function MyClaims({ status }) {
  const claims = useMyClaims()
  if (claims.isLoading) return <LoadingState />
  if (claims.isError)
    return <ErrorState error={claims.error} onRetry={claims.retry} />
  if (claims.isEmpty) {
    return (
      <EmptyState
        icon={PackageSearch}
        title="No claims yet"
        action={
          <Link to="/items" className={buttonVariants()}>
            Browse found items
          </Link>
        }
      >
        When you spot something you lost, claim it and track the status here.
      </EmptyState>
    )
  }
  const shown = status
    ? claims.data.filter((claim) => claim.status === status)
    : claims.data
  if (shown.length === 0) {
    return (
      <EmptyState icon={PackageSearch} title="No claims with this status">
        <Link
          to={recordsUrl({ tab: 'claims' })}
          className="text-brand-700 hover:underline"
        >
          Show all my claims
        </Link>
      </EmptyState>
    )
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {shown.length} {shown.length === 1 ? 'claim' : 'claims'}
      </p>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
        {shown.map((claim) => (
          <li key={claim.id}>
            <Link
              to={`/items/${claim.item.id}`}
              className="flex items-center gap-4 p-4 hover:bg-canvas"
            >
              <ItemImage
                item={claim.item}
                className="size-16 shrink-0 rounded-lg [&_svg]:size-6"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{claim.item.title}</p>
                <p className="truncate text-sm text-muted">
                  {claim.item.location} · {formatDate(claim.item.found_on)}
                </p>
                {claim.finder_email && (
                  <p className="mt-1 truncate text-sm text-emerald-700">
                    Contact the finder: {claim.finder_email}
                  </p>
                )}
              </div>
              <ClaimStatusBadge status={claim.status} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Records() {
  const { tab, status, category } = useRecordFilters()
  return (
    <section id="records" className="scroll-mt-20 space-y-4">
      <div className="flex gap-1 border-b border-line" role="tablist">
        {TABS.map((t) => (
          <Link
            key={t.value}
            to={recordsUrl({ tab: t.value })}
            role="tab"
            aria-selected={tab === t.value}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.value
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <StatusFilter
          tab={tab}
          current={status}
          statuses={tab === 'found' ? ITEM_STATUSES : CLAIM_STATUSES}
          category={category}
        />
        {category && (
          <FilterChip
            label={getCategory(category).label}
            clearTo={recordsUrl({ tab, status })}
          />
        )}
      </div>
      {tab === 'found' ? (
        <FoundItems status={status} category={category} />
      ) : (
        <MyClaims status={status} />
      )}
    </section>
  )
}

export function DashboardPage() {
  useScrollToHash()
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted">
            Your found items, claims and lost item reports at a glance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/items/new" className={buttonVariants()}>
            <Plus className="size-4" aria-hidden /> Report found item
          </Link>
          <Link
            to="/reports/new"
            className={buttonVariants({ variant: 'outline' })}
          >
            Report lost item
          </Link>
        </div>
      </div>
      <Overview />
      <Records />
    </div>
  )
}
