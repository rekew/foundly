import { useEffect } from 'react'

import { useQueryClient } from '@tanstack/react-query'
import { useSetAtom, useStore } from 'jotai'
import { toast } from 'sonner'

import { onUnauthorized } from '../../services/apiClient'
import {
  isAuthenticatedAtom,
  sessionErrorAtom,
  setSessionUserAtom,
} from '../../store'
import { clearPrivateQueries, meQueryKey, useMeQuery } from './queries'

/**
 * Keeps the global session atom in step with the server:
 * - on start-up (and whenever `/auth/me` is refetched) it copies the result in;
 * - when any request comes back 401 it signs the app out.
 * Login and logout update the atom themselves (see `useApplySession`).
 */
export function AuthSync() {
  const me = useMeQuery()
  const queryClient = useQueryClient()
  const setSessionUser = useSetAtom(setSessionUserAtom)
  const setSessionError = useSetAtom(sessionErrorAtom)
  const store = useStore()

  useEffect(() => {
    if (me.isSuccess) setSessionUser(me.data)
    else if (me.isError) setSessionError(me.error)
  }, [
    me.isSuccess,
    me.isError,
    me.data,
    me.error,
    setSessionUser,
    setSessionError,
  ])

  // Registered once; reads the session when a 401 actually happens, so a
  // re-render can never leave an outdated handler in place.
  useEffect(
    () =>
      onUnauthorized(() => {
        if (!store.get(isAuthenticatedAtom)) return
        clearPrivateQueries(queryClient)
        queryClient.setQueryData(meQueryKey, null)
        setSessionUser(null)
        toast.error('Your session has expired. Please log in again.')
      }),
    [store, queryClient, setSessionUser],
  )

  return null
}
