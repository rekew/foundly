import { Link, useNavigate, useParams } from 'react-router'

import { StatusCodes } from 'http-status-codes'
import {
  ArrowLeft,
  Calendar,
  Mail,
  MapPin,
  Pencil,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import { LoadingState } from '@/components/common/LoadingState'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { ClaimStatusBadge } from '../features/claims/ClaimStatusBadge'
import { getCategory } from '../features/items/categories'
import { ItemImage } from '../features/items/ItemImage'
import { CaseMatchList } from '../features/recoveryCases/CaseMatchList'
import { CaseProgress } from '../features/recoveryCases/CaseProgress'
import { CASE_STATUS } from '../features/recoveryCases/caseStatus'
import { CaseStatusBadge } from '../features/recoveryCases/CaseStatusBadge'
import { useRecoveryCaseWorkflow } from '../features/recoveryCases/useRecoveryCaseWorkflow'
import { getErrorMessage } from '../utils/errors'
import { formatDate, formatDateTime } from '../utils/format'

function Panel({ title, children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-line bg-white p-5 sm:p-6 ${className}`}
    >
      {title && <h2 className="mb-4 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

/** Run an action, toast the outcome, and resolve to whether it worked. */
const run = (promise, success) =>
  promise.then(
    () => {
      toast.success(success)
      return true
    },
    (error) => {
      toast.error(getErrorMessage(error))
      return false
    },
  )

function ClaimCard({ claim, reportTitle, onWithdraw, canWithdraw, busy }) {
  return (
    <div className="flex gap-4">
      <ItemImage
        item={claim.item}
        className="size-20 shrink-0 rounded-lg [&_svg]:size-7"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/items/${claim.item.id}`}
            className="font-medium hover:text-brand-700 hover:underline"
          >
            {claim.item.title}
          </Link>
          <ClaimStatusBadge status={claim.status} />
        </div>
        <p className="text-sm text-muted">
          Found at {claim.item.location} on {formatDate(claim.item.found_on)}
          {' · '}claimed {formatDateTime(claim.created_at)}
        </p>
        <p className="whitespace-pre-line rounded-lg bg-canvas p-3 text-sm">
          {claim.message}
        </p>
        {claim.finder_email && (
          <a
            href={`mailto:${claim.finder_email}?subject=${encodeURIComponent(
              `Foundly: ${reportTitle}`,
            )}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 underline"
          >
            <Mail className="size-4" aria-hidden />
            {claim.finder_email}
          </a>
        )}
        {canWithdraw && (
          <Button variant="ghost" size="sm" loading={busy} onClick={onWithdraw}>
            Withdraw claim
          </Button>
        )}
      </div>
    </div>
  )
}

export function ReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const workflow = useRecoveryCaseWorkflow(id)
  const { recoveryCase, matches, actions } = workflow

  if (recoveryCase.isLoading) return <LoadingState />
  if (recoveryCase.isError) {
    return recoveryCase.error?.status === StatusCodes.NOT_FOUND ? (
      <EmptyState
        title="Report not found"
        action={
          <Link to="/reports" className={buttonVariants()}>
            My lost items
          </Link>
        }
      >
        It may have been deleted.
      </EmptyState>
    ) : (
      <ErrorState error={recoveryCase.error} onRetry={recoveryCase.retry} />
    )
  }

  const report = recoveryCase.data
  const category = getCategory(report.category)
  const status = CASE_STATUS[report.status]
  const pastClaims = report.claims.filter(
    (c) => c.id !== report.active_claim?.id,
  )

  const onDelete = () => {
    if (!window.confirm('Delete this report? Claims you sent stay open.'))
      return
    run(workflow.remove(), 'Report deleted').then(
      (ok) => ok && navigate('/reports'),
    )
  }

  return (
    <div className="space-y-6">
      <Link
        to="/reports"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> My lost items
      </Link>

      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <category.icon className="size-4" aria-hidden />
                {category.label}
              </span>
              <CaseStatusBadge status={report.status} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {report.title}
            </h1>
            <p className="flex flex-wrap gap-x-4 text-sm text-muted">
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-4" aria-hidden />
                {report.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-4" aria-hidden />
                Lost {formatDate(report.lost_on)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {actions.canEdit && (
              <Link
                to={`/reports/${report.id}/edit`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <Pencil className="size-4" aria-hidden /> Edit
              </Link>
            )}
            {actions.canClose && (
              <Button
                variant="outline"
                size="sm"
                loading={workflow.isUpdating}
                onClick={() => run(workflow.close(), 'Report closed')}
              >
                <XCircle className="size-4" aria-hidden /> I found it / stop
              </Button>
            )}
            {actions.canReopen && (
              <Button
                variant="outline"
                size="sm"
                loading={workflow.isUpdating}
                onClick={() => run(workflow.reopen(), 'Report reopened')}
              >
                <RotateCcw className="size-4" aria-hidden /> Reopen
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="!text-red-600"
              loading={workflow.isDeleting}
              onClick={onDelete}
            >
              <Trash2 className="size-4" aria-hidden /> Delete
            </Button>
          </div>
        </div>
        <p className="mt-4 whitespace-pre-line leading-relaxed">
          {report.description}
        </p>
        <div className="mt-6 space-y-3 border-t border-line pt-5">
          <CaseProgress status={report.status} />
          <p className="text-sm text-muted" role="status">
            {status.hint}
          </p>
        </div>
      </Panel>

      {report.active_claim && (
        <Panel
          title={
            report.status === 'recovered' ? 'Recovered item' : 'Your claim'
          }
          className={
            report.status === 'recovered' ? 'border-emerald-200' : undefined
          }
        >
          <ClaimCard
            claim={report.active_claim}
            reportTitle={report.title}
            canWithdraw={actions.canWithdraw}
            busy={workflow.isWithdrawing}
            onWithdraw={() =>
              run(
                workflow.withdraw(),
                'Claim withdrawn. Your report is searching again.',
              )
            }
          />
        </Panel>
      )}

      {actions.showMatches && (
        <Panel title="Possible matches">
          {report.status === 'claimed' && (
            <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              You can claim another item once the finder answers or you withdraw
              your current claim.
            </p>
          )}
          {matches.isLoading ? (
            <LoadingState label="Finding matches…" />
          ) : matches.isError ? (
            <ErrorState error={matches.error} onRetry={matches.retry} />
          ) : (
            <CaseMatchList
              matches={matches.data ?? []}
              canClaim={actions.canClaim}
              claimingItemId={workflow.claimingItemId}
              onClaim={(itemId, message) =>
                run(
                  workflow.claimItem(itemId, message),
                  'Claim sent. The finder will review it with your report.',
                )
              }
            />
          )}
        </Panel>
      )}

      {pastClaims.length > 0 && (
        <Panel title="Earlier claims">
          <ul className="space-y-5">
            {pastClaims.map((claim) => (
              <li key={claim.id}>
                <ClaimCard claim={claim} reportTitle={report.title} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}
