import { useMemo } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useFetch } from '../../hooks/useFetch'
import * as profileService from '../../services/profile.service'
import { useCurrentUser } from '../auth/queries'

/**
 * Keys include the user id so one account's cached data can never be shown
 * to another account signed in on the same browser.
 */
export const profileKeys = {
  all: ['profile'],
  user: (userId) => ['profile', userId],
  profile: (userId) => ['profile', userId, 'summary'],
  preferences: (userId) => ['profile', userId, 'preferences'],
  saved: (userId) => ['profile', userId, 'saved'],
  dashboard: (userId) => ['profile', userId, 'dashboard'],
}

export function useProfile() {
  const { user } = useCurrentUser()
  return useFetch({
    queryKey: profileKeys.profile(user?.id),
    queryFn: ({ signal }) => profileService.getProfile({ signal }),
    enabled: Boolean(user),
  })
}

/** Always refetched on mount: it summarises data that other pages change. */
export function useDashboard() {
  const { user } = useCurrentUser()
  return useFetch({
    queryKey: profileKeys.dashboard(user?.id),
    queryFn: ({ signal }) => profileService.getDashboard({ signal }),
    enabled: Boolean(user),
    refetchOnMount: 'always',
    isEmpty: () => false,
  })
}

export function useSavedItems() {
  const { user } = useCurrentUser()
  return useFetch({
    queryKey: profileKeys.saved(user?.id),
    queryFn: ({ signal }) => profileService.listSavedItems({ signal }),
    enabled: Boolean(user),
  })
}

/** `isSaved(itemId)` for the signed-in user; always false for guests. */
export function useSavedItemIds() {
  const saved = useSavedItems()
  const ids = useMemo(
    () => new Set((saved.data ?? []).map((s) => s.item.id)),
    [saved.data],
  )
  return { isSaved: (itemId) => ids.has(itemId), isLoading: saved.isLoading }
}

/**
 * Save / unsave / edit note, updating the saved list optimistically and
 * rolling back if the server refuses.
 */
export function useSavedItemMutations() {
  const queryClient = useQueryClient()
  const { user } = useCurrentUser()
  const key = profileKeys.saved(user?.id)

  const optimistic = (apply) => async (variables) => {
    await queryClient.cancelQueries({ queryKey: key })
    const previous = queryClient.getQueryData(key)
    queryClient.setQueryData(key, (list = []) => apply(list, variables))
    return { previous }
  }
  const rollback = (_error, _variables, context) =>
    queryClient.setQueryData(key, context?.previous)
  const settle = () => {
    queryClient.invalidateQueries({ queryKey: key })
    queryClient.invalidateQueries({ queryKey: profileKeys.profile(user?.id) })
  }

  const save = useMutation({
    mutationFn: ({ item, note = '' }) =>
      profileService.saveItem(item.id, { note }),
    onMutate: optimistic((list, { item, note = '' }) => {
      const now = new Date().toISOString()
      const existing = list.find((s) => s.item.id === item.id)
      return existing
        ? list.map((s) => (s.item.id === item.id ? { ...s, note } : s))
        : [{ item, note, created_at: now, updated_at: now }, ...list]
    }),
    onError: rollback,
    onSettled: settle,
  })

  const unsave = useMutation({
    mutationFn: (itemId) => profileService.unsaveItem(itemId),
    onMutate: optimistic((list, itemId) =>
      list.filter((s) => s.item.id !== itemId),
    ),
    onError: rollback,
    onSettled: settle,
  })

  return { save, unsave }
}
