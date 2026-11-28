import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'

import {
  Calendar,
  MapPin,
  PackageSearch,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Trash2,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { Spinner } from '../components/ui/Spinner'
import { buttonClasses } from '../components/ui/styles'
import { getCategory } from '../features/items/categories'
import {
  CASE_STATUS,
  getCaseActions,
} from '../features/recoveryCases/caseStatus'
import { CaseStatusBadge } from '../features/recoveryCases/CaseStatusBadge'
import {
  useDeleteCase,
  useRecoveryCases,
  useUpdateCase,
} from '../features/recoveryCases/queries'
import { getErrorMessage } from '../utils/errors'
import { formatDate } from '../utils/format'

const FILTERS = ['all', 'searching', 'claimed', 'recovered', 'closed']

/** Edit / close / reopen / delete straight from the list. */
function ReportActions({ report }) {
  const update = useUpdateCase(report.id)
  const remove = useDeleteCase()
  const actions = getCaseActions(report)

  const setClosed = (closed) =>
    update.mutate(
      { closed },
      {
        onSuccess: () =>
          toast.success(closed ? 'Report closed' : 'Report reopened'),
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )

  const onDelete = () => {
    if (
      !window.confirm(`Delete "${report.title}"? Claims you sent stay open.`)
    ) {
      return
    }
    remove.mutate(report.id, {
      onSuccess: () => toast.success('Report deleted'),
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  const iconButton = buttonClasses({ variant: 'ghost', size: 'sm' })
  return (
    <div className="flex shrink-0 items-center gap-1">
      {actions.canEdit && (
        <Link
          to={`/reports/${report.id}/edit`}
          className={iconButton}
          aria-label={`Edit ${report.title}`}
          title="Edit"
        >
          <Pencil className="size-4" aria-hidden />
        </Link>
      )}
      {actions.canClose && (
        <Button
          variant="ghost"
          size="sm"
          loading={update.isPending}
          onClick={() => setClosed(true)}
          aria-label={`Close ${report.title}`}
          title="Close (stop looking)"
        >
          {!update.isPending && <XCircle className="size-4" aria-hidden />}
        </Button>
      )}
      {actions.canReopen && (
        <Button
          variant="ghost"
          size="sm"
          loading={update.isPending}
          onClick={() => setClosed(false)}
          aria-label={`Reopen ${report.title}`}
          title="Reopen"
        >
          {!update.isPending && <RotateCcw className="size-4" aria-hidden />}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="!text-red-600"
        loading={remove.isPending}
        onClick={onDelete}
        aria-label={`Delete ${report.title}`}
        title="Delete"
      >
        {!remove.isPending && <Trash2 className="size-4" aria-hidden />}
      </Button>
    </div>
  )
}

function ReportRow({ report }) {
  const category = getCategory(report.category)
  const claimItem = report.active_claim?.item
  return (
    <li className="flex items-start gap-3 p-4 hover:bg-canvas">
      <span className="rounded-lg bg-brand-50 p-2.5 text-brand-600">
        <category.icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/reports/${report.id}`}
            className="truncate font-medium hover:text-brand-700 hover:underline"
          >
            {report.title}
          </Link>
          <CaseStatusBadge status={report.status} />
        </div>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden />
            {report.location}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5" aria-hidden />
            Lost {formatDate(report.lost_on)}
          </span>
        </p>
        {claimItem && (
          <p className="mt-1 truncate text-sm text-ink">
            {report.status === 'recovered' ? 'Recovered: ' : 'Claimed: '}
            {claimItem.title}
          </p>
        )}
      </div>
      <ReportActions report={report} />
    </li>
  )
}

/**
 * Manage lost item reports (the secondary entity): filter by status, search,
 * and edit / close / reopen / delete from the list. Filter and search live in
 * the URL, so they survive refresh and back/forward.
 */
export function ReportsPage() {
  const reports = useRecoveryCases()
  const [searchParams, setSearchParams] = useSearchParams()
  const status = FILTERS.includes(searchParams.get('status'))
    ? searchParams.get('status')
    : 'all'
  const q = searchParams.get('q') ?? ''

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (!value || value === 'all') next.delete(key)
    else next.set(key, value)
    setSearchParams(next, { replace: key === 'q' })
  }

  const counts = useMemo(() => {
    const result = { all: 0 }
    for (const r of reports.data ?? []) {
      result.all += 1
      result[r.status] = (result[r.status] ?? 0) + 1
    }
    return result
  }, [reports.data])

  // Reports are a user's own short list, fetched in full, so filtering it
  // here is fine (unlike the paginated found-items list).
  const visible = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (reports.data ?? []).filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!term ||
          `${r.title} ${r.description} ${r.location}`
            .toLowerCase()
            .includes(term)),
    )
  }, [reports.data, status, q])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            My lost items
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage your lost item reports. Each one is matched against found
            items.
          </p>
        </div>
        <Link to="/reports/new" className={buttonClasses()}>
          <Plus className="size-4" aria-hidden /> Report lost item
        </Link>
      </div>

      {reports.isLoading ? (
        <Spinner />
      ) : reports.isError ? (
        <ErrorState error={reports.error} onRetry={reports.retry} />
      ) : reports.isEmpty ? (
        <EmptyState
          icon={PackageSearch}
          title="No lost items reported"
          action={
            <Link to="/reports/new" className={buttonClasses()}>
              Report lost item
            </Link>
          }
        >
          Tell us what you lost. We&apos;ll show found items that could be yours
          and help you claim them.
        </EmptyState>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="-mx-1 flex gap-1 overflow-x-auto px-1"
              role="group"
              aria-label="Filter by status"
            >
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={status === f}
                  onClick={() => setParam('status', f)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
                    status === f
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-line bg-white text-muted hover:text-ink'
                  }`}
                >
                  {f === 'all' ? 'All' : CASE_STATUS[f].label} ({counts[f] ?? 0}
                  )
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <Input
                type="search"
                value={q}
                onChange={(e) => setParam('q', e.target.value)}
                placeholder="Search your reports"
                aria-label="Search your reports"
                className="pl-9"
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={SearchX} title="No reports match">
              Try another status or search term.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {visible.map((report) => (
                <ReportRow key={report.id} report={report} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
