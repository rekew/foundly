import { useCallback, useMemo } from 'react'

import { useCurrentUser } from '../auth/queries'
import { useCreateClaim, useMyClaims, useWithdrawClaim } from './queries'

/**
 * Where the signed-in user stands on claiming one item.
 *
 * - `guest`     not signed in
 * - `own-item`  the user reported this item, so can't claim it
 * - `loading`   their claims are still loading
 * - `error`     their claims couldn't be loaded
 * - `active`    they have a pending or approved claim (see `activeClaim`)
 * - `closed`    the item was returned to someone else
 * - `available` they can send a claim (`hasRejectedClaim` if a previous one
 *               was declined)
 *
 * Pure so it can be tested without React.
 *
 * @param {{
 *   item: { id: number, status: 'open'|'returned', finder_id: number },
 *   user: { id: number } | null,
 *   claims: import('../../services/claims.service').MyClaim[] | undefined,
 *   claimsStatus: 'idle'|'loading'|'error'|'empty'|'success',
 * }} input
 */
export function getClaimState({ item, user, claims, claimsStatus }) {
  const base = {
    activeClaim: null,
    hasRejectedClaim: false,
    canClaim: false,
    canWithdraw: false,
  }
  if (!user) return { ...base, state: 'guest' }
  if (item.finder_id === user.id) return { ...base, state: 'own-item' }
  if (claimsStatus === 'loading' || claimsStatus === 'idle')
    return { ...base, state: 'loading' }
  if (claimsStatus === 'error') return { ...base, state: 'error' }

  const forItem = (claims ?? []).filter((c) => c.item_id === item.id)
  const activeClaim = forItem.find((c) => c.status !== 'rejected') ?? null
  const hasRejectedClaim = forItem.some((c) => c.status === 'rejected')

  if (activeClaim) {
    return {
      ...base,
      state: 'active',
      activeClaim,
      hasRejectedClaim,
      canWithdraw: activeClaim.status === 'pending',
    }
  }
  if (item.status !== 'open') {
    return { ...base, state: 'closed', hasRejectedClaim }
  }
  return { ...base, state: 'available', hasRejectedClaim, canClaim: true }
}

/**
 * Everything the item page needs for the claimant side: the user's claim
 * state for `item`, and actions to send or withdraw a claim. The actions
 * return promises and refuse to run when the state doesn't allow them.
 */
export function useItemClaim(item) {
  const { user, isAuthenticated } = useCurrentUser()
  const myClaims = useMyClaims({ enabled: isAuthenticated })
  const createClaim = useCreateClaim(item.id)
  const withdrawClaim = useWithdrawClaim()

  const claimState = useMemo(
    () =>
      getClaimState({
        item,
        user,
        claims: myClaims.data,
        claimsStatus: myClaims.status,
      }),
    [item, user, myClaims.data, myClaims.status],
  )

  const { canClaim, canWithdraw, activeClaim } = claimState
  const createMutate = createClaim.mutateAsync
  const withdrawMutate = withdrawClaim.mutateAsync

  const submit = useCallback(
    (message, recoveryCaseId = null) => {
      if (!canClaim) {
        return Promise.reject(new Error('You cannot claim this item'))
      }
      return createMutate({ message, recovery_case_id: recoveryCaseId })
    },
    [canClaim, createMutate],
  )

  const withdraw = useCallback(() => {
    if (!canWithdraw) {
      return Promise.reject(new Error('There is no pending claim to withdraw'))
    }
    return withdrawMutate(activeClaim.id)
  }, [canWithdraw, activeClaim, withdrawMutate])

  return {
    ...claimState,
    error: myClaims.error,
    retry: myClaims.retry,
    submit,
    withdraw,
    isSubmitting: createClaim.isPending,
    isWithdrawing: withdrawClaim.isPending,
  }
}
