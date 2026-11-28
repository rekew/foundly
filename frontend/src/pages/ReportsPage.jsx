import { Link } from 'react-router'

import { Calendar, MapPin, PackageSearch, Plus } from 'lucide-react'

import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { Spinner } from '../components/ui/Spinner'
import { buttonClasses } from '../components/ui/styles'
import { getCategory } from '../features/items/categories'
import { CASE_STATUS } from '../features/recoveryCases/caseStatus'
import { CaseStatusBadge } from '../features/recoveryCases/CaseStatusBadge'
import { useRecoveryCases } from '../features/recoveryCases/queries'
import { formatDate } from '../utils/format'

const ORDER = ['claimed', 'searching', 'recovered', 'closed']

function ReportRow({ report }) {
  const category = getCategory(report.category)
  const claimItem = report.active_claim?.item
  return (
    <li>
      <Link
        to={`/reports/${report.id}`}
        className="flex items-start gap-4 p-4 hover:bg-canvas"
      >
        <span className="rounded-lg bg-brand-50 p-2.5 text-brand-600">
          <category.icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{report.title}</p>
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
        <CaseStatusBadge status={report.status} />
      </Link>
    </li>
  )
}

export function ReportsPage() {
  const reports = useRecoveryCases()

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            My lost items
          </h1>
          <p className="mt-1 text-sm text-muted">
            Report what you lost and we&apos;ll match it against found items.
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
        ORDER.map((status) => {
          const group = reports.data.filter((r) => r.status === status)
          if (group.length === 0) return null
          return (
            <section key={status} aria-labelledby={`group-${status}`}>
              <h2
                id={`group-${status}`}
                className="mb-2 text-sm font-semibold text-muted"
              >
                {CASE_STATUS[status].label} ({group.length})
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
                {group.map((report) => (
                  <ReportRow key={report.id} report={report} />
                ))}
              </ul>
            </section>
          )
        })
      )}
    </div>
  )
}
