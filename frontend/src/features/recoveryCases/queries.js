import { useMutation, useQueryClient } from '@tanstack/react-query'
import { StatusCodes } from 'http-status-codes'

import { useFetch } from '../../hooks/useFetch'
import * as casesService from '../../services/recoveryCases.service'
import { claimKeys } from '../claims/queries'
import { itemKeys } from '../items/queries'

export const caseKeys = {
  all: ['recoveryCases'],
  list: () => ['recoveryCases', 'list'],
  detail: (id) => ['recoveryCases', 'detail', String(id)],
  matches: (id) => ['recoveryCases', 'matches', String(id)],
}

export function useRecoveryCases({ enabled = true } = {}) {
  return useFetch({
    queryKey: caseKeys.list(),
    queryFn: ({ signal }) => casesService.listRecoveryCases({ signal }),
    enabled,
  })
}

export function useRecoveryCase(id) {
  return useFetch({
    queryKey: caseKeys.detail(id),
    queryFn: ({ signal }) => casesService.getRecoveryCaseById(id, { signal }),
    retry: (count, error) =>
      error?.status !== StatusCodes.NOT_FOUND && count < 2,
  })
}

export function useCaseMatches(id, { enabled = true } = {}) {
  return useFetch({
    queryKey: caseKeys.matches(id),
    queryFn: ({ signal }) => casesService.listCaseMatches(id, { signal }),
    enabled,
  })
}

/** After anything that can change a case's status, refresh what shows it. */
export function invalidateCaseData(queryClient) {
  queryClient.invalidateQueries({ queryKey: caseKeys.all })
  queryClient.invalidateQueries({ queryKey: claimKeys.mine() })
}

export function useCreateCase() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => casesService.createRecoveryCase(payload),
    onSuccess: (created) => {
      queryClient.setQueryData(caseKeys.detail(created.id), created)
      queryClient.invalidateQueries({ queryKey: caseKeys.list() })
    },
  })
}

export function useUpdateCase(id) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) => casesService.updateRecoveryCase(id, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(caseKeys.detail(id), updated)
      queryClient.invalidateQueries({ queryKey: caseKeys.list() })
      // Category or date edits change which items match.
      queryClient.invalidateQueries({ queryKey: caseKeys.matches(id) })
    },
  })
}

export function useDeleteCase() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => casesService.deleteRecoveryCase(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: caseKeys.detail(id) })
      queryClient.removeQueries({ queryKey: caseKeys.matches(id) })
      invalidateCaseData(queryClient)
    },
  })
}

export function useClaimFromCase(id) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, message }) =>
      casesService.claimFromCase(id, { item_id: itemId, message }),
    onSuccess: (_, { itemId }) => {
      invalidateCaseData(queryClient)
      queryClient.invalidateQueries({ queryKey: itemKeys.detail(itemId) })
    },
  })
}
