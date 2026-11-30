import { Link, useNavigate, useParams } from 'react-router'

import { useQueryClient } from '@tanstack/react-query'
import { StatusCodes } from 'http-status-codes'
import {
  ArrowLeft,
  Calendar,
  CircleCheck,
  CircleDot,
  Clock,
  Hash,
  Mail,
  MapPin,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'

import { LoadingState } from '@/components/common/LoadingState'
import { Button, buttonVariants } from '@/components/ui/button'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { useCurrentUser } from '../features/auth/queries'
import { ClaimForm } from '../features/claims/ClaimForm'
import { ClaimStatusBadge } from '../features/claims/ClaimStatusBadge'
import { ItemClaimsPanel } from '../features/claims/ItemClaimsPanel'
import { claimKeys } from '../features/claims/queries'
import { useItemClaim } from '../features/claims/useItemClaim'
import { getCategory } from '../features/items/categories'
import { ItemImage } from '../features/items/ItemImage'
import { ItemStatusBadge } from '../features/items/ItemStatusBadge'
import {
  useDeleteItem,
  useItem,
  useUpdateItem,
} from '../features/items/queries'
import { SaveItemButton } from '../features/profile/SaveItemButton'
import { useRecoveryCases } from '../features/recoveryCases/queries'
import { getErrorMessage } from '../utils/errors'
import { formatDate, formatDateTime } from '../utils/format'

function Panel({ title, children }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      {title && <h2 className="mb-4 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

/** The user's reports that can still claim, same category first. */
function useLinkableReports(item, enabled) {
  const reports = useRecoveryCases({ enabled })
  const searching = (reports.data ?? []).filter((r) => r.status === 'searching')
  const sorted = [
    ...searching.filter((r) => r.category === item.category),
    ...searching.filter((r) => r.category !== item.category),
  ]
  const suggested = sorted[0]?.category === item.category ? sorted[0].id : null
  return { reports: sorted, suggested, ready: !reports.isLoading }
}

function ClaimantPanel({ item }) {
  const claim = useItemClaim(item)
  const { activeClaim } = claim
  const linkable = useLinkableReports(item, claim.state === 'available')

  if (claim.state === 'guest') {
    return (
      <Panel title="Is this yours?">
        <p className="mb-4 text-sm text-muted">
          Log in to send a claim to the person who found it.
        </p>
        <Link
          to={`/login?next=/items/${item.id}`}
          className={`${buttonVariants()} w-full`}
        >
          Log in to claim
        </Link>
      </Panel>
    )
  }

  if (claim.state === 'loading') return <LoadingState />
  if (claim.state === 'error') {
    return <ErrorState error={claim.error} onRetry={claim.retry} />
  }

  if (claim.state === 'active') {
    return (
      <Panel title="Your claim">
        <div className="mb-3 flex items-center justify-between">
          <ClaimStatusBadge status={activeClaim.status} />
          <span className="text-xs text-muted">
            {formatDateTime(activeClaim.created_at)}
          </span>
        </div>
        <p className="whitespace-pre-line rounded-lg bg-canvas p-3 text-sm">
          {activeClaim.message}
        </p>
        {activeClaim.status === 'approved' && activeClaim.finder_email && (
          <div className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-medium">
              Good news! The finder approved your claim.
            </p>
            <p className="mt-1">Contact them to arrange the hand-over:</p>
            <a
              href={`mailto:${activeClaim.finder_email}?subject=${encodeURIComponent(
                `Foundly: ${item.title}`,
              )}`}
              className="mt-2 inline-flex items-center gap-1.5 font-medium text-emerald-800 underline"
            >
              <Mail className="size-4" aria-hidden />
              {activeClaim.finder_email}
            </a>
          </div>
        )}
        {claim.canWithdraw && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3"
            loading={claim.isWithdrawing}
            onClick={() =>
              claim.withdraw().then(
                () => toast.success('Claim withdrawn'),
                (error) => toast.error(getErrorMessage(error)),
              )
            }
          >
            Withdraw claim
          </Button>
        )}
      </Panel>
    )
  }

  if (claim.state === 'closed') {
    return (
      <Panel>
        <p className="text-sm text-muted">
          This item has already been returned to its owner.
        </p>
      </Panel>
    )
  }

  return (
    <Panel title="Is this yours?">
      {claim.hasRejectedClaim && (
        <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Your previous claim wasn't approved. You can try again with more
          details.
        </p>
      )}
      {!linkable.ready ? (
        <LoadingState />
      ) : (
        <ClaimForm
          reports={linkable.reports}
          defaultReportId={linkable.suggested}
          submitting={claim.isSubmitting}
          onSubmit={(message, reportId) =>
            claim.submit(message, reportId).then(
              () => {
                toast.success('Claim sent. The finder will review it.')
                return true
              },
              (error) => {
                toast.error(getErrorMessage(error))
                return false
              },
            )
          }
        />
      )}
    </Panel>
  )
}

function FinderPanel({ item }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const deleteItem = useDeleteItem()
  const updateItem = useUpdateItem(item.id)
  const isReturned = item.status === 'returned'

  const onToggleStatus = () => {
    if (
      !isReturned &&
      !window.confirm(
        'Mark this item as returned? Any pending claims will be declined.',
      )
    )
      return
    updateItem.mutate(
      { status: isReturned ? 'open' : 'returned' },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: claimKeys.forItem(item.id),
          })
          toast.success(isReturned ? 'Listing reopened' : 'Marked as returned')
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    )
  }

  const onDelete = () => {
    if (!window.confirm('Delete this listing? This cannot be undone.')) return
    deleteItem.mutate(item.id, {
      onSuccess: () => {
        toast.success('Listing deleted')
        navigate('/dashboard')
      },
      onError: (error) => toast.error(getErrorMessage(error)),
    })
  }

  return (
    <>
      <Panel>
        <p className="mb-4 text-sm text-muted">You reported this item.</p>
        <div className="flex gap-2">
          <Link
            to={`/items/${item.id}/edit`}
            className={`${buttonVariants({ variant: 'outline' })} flex-1`}
          >
            <Pencil className="size-4" aria-hidden /> Edit
          </Link>
          <Button
            variant="outline"
            className="flex-1 !text-red-600"
            loading={deleteItem.isPending}
            onClick={onDelete}
          >
            <Trash2 className="size-4" aria-hidden /> Delete
          </Button>
        </div>
        <Button
          variant={isReturned ? 'secondary' : undefined}
          className="mt-2 w-full"
          loading={updateItem.isPending}
          onClick={onToggleStatus}
        >
          {isReturned ? (
            <>
              <RotateCcw className="size-4" aria-hidden /> Reopen listing
            </>
          ) : (
            <>
              <CircleCheck className="size-4" aria-hidden /> Mark as returned
            </>
          )}
        </Button>
      </Panel>
      <Panel title="Claims">
        <ItemClaimsPanel item={item} />
      </Panel>
    </>
  )
}

function DetailField({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 text-brand-600" aria-hidden />
      <div>
        <dt className="text-muted">{label}</dt>
        <dd className="font-medium">{children}</dd>
      </div>
    </div>
  )
}

export function ItemPage() {
  const { id } = useParams()
  const { user } = useCurrentUser()
  const item = useItem(id)

  if (item.isLoading) return <LoadingState />
  if (item.isError) {
    return item.error?.status === StatusCodes.NOT_FOUND ? (
      <EmptyState
        title="Item not found"
        action={
          <Link to="/items" className={buttonVariants()}>
            Browse items
          </Link>
        }
      >
        It may have been removed by the person who found it.
      </EmptyState>
    ) : (
      <ErrorState error={item.error} onRetry={item.retry} />
    )
  }

  const data = item.data
  const category = getCategory(data.category)
  const isFinder = user?.id === data.finder_id

  return (
    <div className="space-y-6">
      <Link
        to="/items"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to all items
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <article className="overflow-hidden rounded-2xl border border-line bg-white">
          <ItemImage item={data} className="aspect-[16/9] w-full" />
          <div className="space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-muted">
                <category.icon className="size-4" aria-hidden />
                {category.label}
              </span>
              <ItemStatusBadge status={data.status} />
              {!isFinder && <SaveItemButton item={data} className="ml-auto" />}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {data.title}
            </h1>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <DetailField icon={category.icon} label="Category">
                {category.label}
              </DetailField>
              <DetailField icon={CircleDot} label="Status">
                {data.status === 'returned'
                  ? 'Returned to owner'
                  : 'Waiting for its owner'}
              </DetailField>
              <DetailField icon={MapPin} label="Found at">
                {data.location}
              </DetailField>
              <DetailField icon={Calendar} label="Found on">
                {formatDate(data.found_on)}
              </DetailField>
              <DetailField icon={Clock} label="Posted">
                {formatDateTime(data.created_at)}
              </DetailField>
              <DetailField icon={Hash} label="Reference">
                #{data.id}
              </DetailField>
            </dl>
            <p className="whitespace-pre-line leading-relaxed text-ink">
              {data.description}
            </p>
            {data.status === 'returned' && (
              <p className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <CircleCheck className="size-4" aria-hidden />
                This item has been returned to its owner.
              </p>
            )}
          </div>
        </article>

        <aside className="space-y-6">
          {isFinder ? (
            <FinderPanel item={data} />
          ) : (
            <ClaimantPanel item={data} />
          )}
        </aside>
      </div>
    </div>
  )
}
