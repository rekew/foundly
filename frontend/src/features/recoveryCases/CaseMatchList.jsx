import { useState } from 'react'
import { Link } from 'react-router'

import { zodResolver } from '@hookform/resolvers/zod'
import { Calendar, MapPin, SearchX } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { FormField } from '@/components/common/FormField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '../../components/common/EmptyState'
import { formatDate } from '../../utils/format'
import { ItemImage } from '../items/ItemImage'
import { matchStrength } from './caseStatus'

const schema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Add a detail only the owner would know (10+ characters)')
    .max(2000),
})

function ClaimMatchForm({ onSubmit, onCancel, submitting }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { message: '' } })
  return (
    <form
      noValidate
      className="mt-3 space-y-3"
      onSubmit={handleSubmit(({ message }) => onSubmit(message))}
    >
      <FormField
        label="Why is this yours?"
        error={errors.message?.message}
        hint="The finder sees this together with your report."
      >
        {(a11y) => <Textarea {...a11y} rows={3} {...register('message')} />}
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={submitting}>
          Send claim
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/**
 * Ranked found items for a report. `onClaim(itemId, message)` resolves to
 * `true` when the claim was sent (the inline form then closes) or `false`.
 */
export function CaseMatchList({ matches, canClaim, onClaim, claimingItemId }) {
  const [openFor, setOpenFor] = useState(null)

  if (matches.length === 0) {
    return (
      <EmptyState icon={SearchX} title="No matches yet">
        Nobody has reported a matching item since you lost it. New items are
        matched automatically, so check back soon.
      </EmptyState>
    )
  }

  return (
    <ul className="space-y-3">
      {matches.map(({ item, score, reasons, already_claimed: claimed }) => {
        const strength = matchStrength(score)
        return (
          <li
            key={item.id}
            className="rounded-xl border border-line bg-white p-4"
          >
            <div className="flex gap-4">
              <ItemImage
                item={item}
                className="size-20 shrink-0 rounded-lg [&_svg]:size-7"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/items/${item.id}`}
                    className="font-medium text-ink hover:text-brand-700 hover:underline"
                  >
                    {item.title}
                  </Link>
                  <Badge variant={strength.tone}>
                    {strength.label} · {score}%
                  </Badge>
                </div>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-black/5"
                  role="meter"
                  aria-label="Match score"
                  aria-valuenow={score}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-brand-600"
                    style={{ width: `${score}%` }}
                  />
                </div>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden />
                    {item.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3.5" aria-hidden />
                    Found {formatDate(item.found_on)}
                  </span>
                </p>
                <ul className="flex flex-wrap gap-1.5">
                  {reasons.map((reason) => (
                    <li
                      key={reason}
                      className="rounded-md bg-canvas px-2 py-0.5 text-xs text-muted"
                    >
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {claimed ? (
              <p className="mt-3 text-sm text-muted">
                You already have a claim on this item.
              </p>
            ) : openFor === item.id ? (
              <ClaimMatchForm
                submitting={claimingItemId === item.id}
                onCancel={() => setOpenFor(null)}
                onSubmit={async (message) => {
                  if (await onClaim(item.id, message)) setOpenFor(null)
                }}
              />
            ) : (
              canClaim && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => setOpenFor(item.id)}
                >
                  This is mine
                </Button>
              )
            )}
          </li>
        )
      })}
    </ul>
  )
}
