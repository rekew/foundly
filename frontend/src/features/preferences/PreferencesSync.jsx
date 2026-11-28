import { useEffect } from 'react'

import { useAtomValue, useSetAtom } from 'jotai'

import { useFetch } from '../../hooks/useFetch'
import * as profileService from '../../services/profile.service'
import { currentUserAtom, preferencesAtom } from '../../store'
import { profileKeys } from '../profile/queries'
import { fromServerPreferences } from './usePreferences'

/**
 * Loads the signed-in user's saved preferences from the server into the
 * preferences atom (which is also this browser's cache of them). Renders
 * nothing. Guests keep their browser-only preferences.
 */
export function PreferencesSync() {
  const user = useAtomValue(currentUserAtom)
  const setPreferences = useSetAtom(preferencesAtom)
  const server = useFetch({
    queryKey: profileKeys.preferences(user?.id),
    queryFn: ({ signal }) => profileService.getPreferences({ signal }),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    if (user && server.data) setPreferences(fromServerPreferences(server.data))
  }, [user, server.data, setPreferences])

  return null
}
