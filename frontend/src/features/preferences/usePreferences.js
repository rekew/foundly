import { useCallback } from 'react'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAtomValue, useSetAtom } from 'jotai'

import * as profileService from '../../services/profile.service'
import {
  currentUserAtom,
  preferencesAtom,
  resetPreferencesAtom,
} from '../../store'
import { profileKeys } from '../profile/queries'

export const PREFERENCES_MUTATION_KEY = ['profile', 'preferences', 'update']

/** App shape ↔ API shape. */
export const toServerPreferences = (prefs) => {
  const out = {}
  if (prefs.pageSize !== undefined) out.page_size = prefs.pageSize
  if (prefs.cardDensity !== undefined) out.card_density = prefs.cardDensity
  return out
}
export const fromServerPreferences = (prefs) => ({
  pageSize: prefs.page_size,
  cardDensity: prefs.card_density,
})

/**
 * Current preferences plus `update(patch)`.
 *
 * Everyone reads the Jotai atom, so the UI updates instantly. Guests' changes
 * stay in this browser. Signed-in users' changes are also saved to their
 * account (`PATCH /me/preferences`); `PreferencesSync` loads them back on
 * login, on any device. If saving fails the account's value is restored.
 */
export function usePreferences() {
  const preferences = useAtomValue(preferencesAtom)
  const setLocal = useSetAtom(preferencesAtom)
  const reset = useSetAtom(resetPreferencesAtom)
  const user = useAtomValue(currentUserAtom)
  const queryClient = useQueryClient()

  const saveRemote = useMutation({
    mutationKey: PREFERENCES_MUTATION_KEY,
    mutationFn: (patch) => profileService.updatePreferences(patch),
    onSuccess: (saved) => {
      // Only the last of several quick changes may overwrite local state;
      // earlier responses would briefly undo the newer change.
      if (
        queryClient.isMutating({ mutationKey: PREFERENCES_MUTATION_KEY }) <= 1
      ) {
        queryClient.setQueryData(profileKeys.preferences(user?.id), saved)
      }
    },
    onError: () => {
      // Put back what the account has. Done directly: a refetch returning the
      // same data wouldn't trigger PreferencesSync again.
      const key = profileKeys.preferences(user?.id)
      const saved = queryClient.getQueryData(key)
      if (saved) setLocal(fromServerPreferences(saved))
      queryClient.invalidateQueries({ queryKey: key })
    },
  })
  const { mutateAsync } = saveRemote

  const update = useCallback(
    (patch) => {
      setLocal(patch)
      return user ? mutateAsync(toServerPreferences(patch)) : Promise.resolve()
    },
    [setLocal, user, mutateAsync],
  )

  return {
    preferences,
    update,
    reset,
    isSaving: saveRemote.isPending,
    isSynced: Boolean(user),
  }
}
