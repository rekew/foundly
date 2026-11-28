import { useCallback, useMemo } from 'react'

import { useWithdrawClaim } from '../claims/queries'
import { getCaseActions } from './caseStatus'
import {
  useCaseMatches,
  useClaimFromCase,
  useDeleteCase,
  useRecoveryCase,
  useUpdateCase,
} from './queries'

const refuse = (message) => Promise.reject(new Error(message))

/**
 * Business logic for one lost-item report: loads it and its matches, works
 * out which actions are allowed, and exposes them as promise-returning
 * functions that refuse anything the current status doesn't allow.
 */
export function useRecoveryCaseWorkflow(id) {
  const recoveryCase = useRecoveryCase(id)
  const data = recoveryCase.data
  const actions = useMemo(() => (data ? getCaseActions(data) : null), [data])

  const matches = useCaseMatches(id, { enabled: Boolean(actions?.showMatches) })
  const claimMutation = useClaimFromCase(id)
  const updateMutation = useUpdateCase(id)
  const deleteMutation = useDeleteCase()
  const withdrawMutation = useWithdrawClaim()

  const claimMutate = claimMutation.mutateAsync
  const updateMutate = updateMutation.mutateAsync
  const deleteMutate = deleteMutation.mutateAsync
  const withdrawMutate = withdrawMutation.mutateAsync

  const claimItem = useCallback(
    (itemId, message) =>
      actions?.canClaim
        ? claimMutate({ itemId, message })
        : refuse('This report cannot claim an item right now'),
    [actions, claimMutate],
  )

  const close = useCallback(
    () =>
      actions?.canClose
        ? updateMutate({ closed: true })
        : refuse('This report cannot be closed right now'),
    [actions, updateMutate],
  )

  const reopen = useCallback(
    () =>
      actions?.canReopen
        ? updateMutate({ closed: false })
        : refuse('This report is not closed'),
    [actions, updateMutate],
  )

  const withdraw = useCallback(
    () =>
      actions?.canWithdraw
        ? withdrawMutate(data.active_claim.id)
        : refuse('There is no pending claim to withdraw'),
    [actions, data, withdrawMutate],
  )

  const remove = useCallback(() => deleteMutate(Number(id)), [deleteMutate, id])

  return {
    recoveryCase,
    matches,
    actions,
    claimItem,
    claimingItemId: claimMutation.isPending
      ? claimMutation.variables?.itemId
      : null,
    close,
    reopen,
    withdraw,
    remove,
    isUpdating: updateMutation.isPending,
    isWithdrawing: withdrawMutation.isPending,
    isDeleting: deleteMutation.isPending,
  }
}
