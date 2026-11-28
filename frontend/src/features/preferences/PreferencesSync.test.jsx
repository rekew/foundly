import { act, render, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as profileService from '../../services/profile.service'
import { preferencesAtom, setSessionUserAtom } from '../../store'
import { createWrapper } from '../../test/utils'
import { PreferencesSync } from './PreferencesSync'
import { usePreferences } from './usePreferences'

vi.mock('../../services/profile.service')

const ann = { id: 1, email: 'ann@example.com' }
const bob = { id: 2, email: 'bob@example.com' }

/** A fake server: preferences per user id, scoped to the "current session". */
function fakeServer() {
  const rows = {
    [ann.id]: { page_size: 24, card_density: 'compact' },
    [bob.id]: { page_size: 12, card_density: 'comfortable' },
  }
  let sessionUser = null
  profileService.getPreferences.mockImplementation(async () => ({
    ...rows[sessionUser.id],
    updated_at: 'x',
  }))
  profileService.updatePreferences.mockImplementation(async (patch) => {
    rows[sessionUser.id] = { ...rows[sessionUser.id], ...patch }
    return { ...rows[sessionUser.id], updated_at: 'y' }
  })
  return { rows, login: (u) => (sessionUser = u) }
}

function setup() {
  const wrapper = createWrapper()
  const { store } = wrapper
  render(<PreferencesSync />, { wrapper: wrapper.Wrapper })
  const hook = renderHook(() => usePreferences(), { wrapper: wrapper.Wrapper })
  const prefs = () => store.get(preferencesAtom)
  return { store, hook, prefs }
}

describe('preferences persistence', () => {
  let server
  beforeEach(() => {
    server = fakeServer()
  })

  it('guests keep preferences in the browser only', async () => {
    const { store, hook, prefs } = setup()
    store.set(setSessionUserAtom, null)
    await act(() => hook.result.current.update({ pageSize: 48 }))
    expect(prefs().pageSize).toBe(48)
    expect(profileService.updatePreferences).not.toHaveBeenCalled()
    expect(profileService.getPreferences).not.toHaveBeenCalled()
  })

  it("loads the account's preferences on login and saves changes to it", async () => {
    const { store, hook, prefs } = setup()
    server.login(ann)
    act(() => store.set(setSessionUserAtom, ann))
    await waitFor(() =>
      expect(prefs()).toEqual({ pageSize: 24, cardDensity: 'compact' }),
    )

    await act(() => hook.result.current.update({ pageSize: 48 }))
    expect(prefs().pageSize).toBe(48)
    expect(profileService.updatePreferences).toHaveBeenCalledWith({
      page_size: 48,
    })
    expect(server.rows[ann.id].page_size).toBe(48)
  })

  it('survives logout and login, and never mixes accounts', async () => {
    const { store, hook, prefs } = setup()

    server.login(ann)
    act(() => store.set(setSessionUserAtom, ann))
    await waitFor(() => expect(prefs().pageSize).toBe(24))
    await act(() => hook.result.current.update({ cardDensity: 'comfortable' }))

    // Logout: back to the guest's (default) preferences.
    act(() => store.set(setSessionUserAtom, null))
    expect(prefs()).toEqual({ pageSize: 12, cardDensity: 'comfortable' })

    // Bob logs in on the same browser: Bob's, not Ann's.
    server.login(bob)
    act(() => store.set(setSessionUserAtom, bob))
    await waitFor(() =>
      expect(profileService.getPreferences).toHaveBeenCalledTimes(2),
    )
    expect(prefs()).toEqual({ pageSize: 12, cardDensity: 'comfortable' })

    // Ann logs in again: her saved change is still there.
    act(() => store.set(setSessionUserAtom, null))
    server.login(ann)
    act(() => store.set(setSessionUserAtom, ann))
    await waitFor(() =>
      expect(prefs()).toEqual({ pageSize: 24, cardDensity: 'comfortable' }),
    )
  })

  it('restores the account value when saving fails', async () => {
    const { store, hook, prefs } = setup()
    server.login(ann)
    act(() => store.set(setSessionUserAtom, ann))
    await waitFor(() => expect(prefs().pageSize).toBe(24))

    profileService.updatePreferences.mockRejectedValueOnce(new Error('offline'))
    await act(() =>
      hook.result.current.update({ pageSize: 48 }).catch(() => {}),
    )
    await waitFor(() => expect(prefs().pageSize).toBe(24))
  })
})
