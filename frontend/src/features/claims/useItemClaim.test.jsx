import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as claimsService from '../../services/claims.service'
import { setSessionUserAtom } from '../../store'
import { createWrapper } from '../../test/utils'
import { getClaimState, useItemClaim } from './useItemClaim'

vi.mock('../../services/claims.service')

const ann = { id: 1, email: 'ann@example.com' }
const item = { id: 10, status: 'open', finder_id: 99, title: 'Wallet' }
const claim = (overrides) => ({
  id: 1,
  item_id: item.id,
  claimant_id: ann.id,
  message: 'It has my student card inside.',
  status: 'pending',
  created_at: '2026-11-28T10:00:00Z',
  finder_email: null,
  ...overrides,
})

describe('getClaimState', () => {
  const ready = { user: ann, claimsStatus: 'success' }

  it('asks guests to log in', () => {
    expect(getClaimState({ item, user: null }).state).toBe('guest')
  })

  it("doesn't let finders claim their own item", () => {
    const own = { ...item, finder_id: ann.id }
    expect(getClaimState({ ...ready, item: own, claims: [] })).toMatchObject({
      state: 'own-item',
      canClaim: false,
    })
  })

  it('waits for claims, and surfaces load errors', () => {
    expect(
      getClaimState({ item, user: ann, claimsStatus: 'loading' }).state,
    ).toBe('loading')
    expect(
      getClaimState({ item, user: ann, claimsStatus: 'error' }).state,
    ).toBe('error')
  })

  it('allows claiming an open item with no claim', () => {
    expect(getClaimState({ ...ready, item, claims: [] })).toMatchObject({
      state: 'available',
      canClaim: true,
      hasRejectedClaim: false,
    })
  })

  it('shows the pending claim and allows withdrawing it', () => {
    const pending = claim()
    expect(getClaimState({ ...ready, item, claims: [pending] })).toMatchObject({
      state: 'active',
      activeClaim: pending,
      canClaim: false,
      canWithdraw: true,
    })
  })

  it('shows an approved claim even after the item was returned', () => {
    const approved = claim({ status: 'approved' })
    const returned = { ...item, status: 'returned' }
    expect(
      getClaimState({ ...ready, item: returned, claims: [approved] }),
    ).toMatchObject({
      state: 'active',
      activeClaim: approved,
      canWithdraw: false,
    })
  })

  it('lets the user retry after a rejected claim', () => {
    expect(
      getClaimState({
        ...ready,
        item,
        claims: [claim({ status: 'rejected' })],
      }),
    ).toMatchObject({
      state: 'available',
      canClaim: true,
      hasRejectedClaim: true,
    })
  })

  it('closes claiming once the item went to someone else', () => {
    const returned = { ...item, status: 'returned' }
    expect(
      getClaimState({ ...ready, item: returned, claims: [] }),
    ).toMatchObject({
      state: 'closed',
      canClaim: false,
    })
  })

  it('ignores claims for other items', () => {
    const other = claim({ item_id: 11 })
    expect(getClaimState({ ...ready, item, claims: [other] }).state).toBe(
      'available',
    )
  })
})

describe('useItemClaim', () => {
  let wrapper

  beforeEach(() => {
    wrapper = createWrapper()
    wrapper.store.set(setSessionUserAtom, ann)
  })

  const render = (target = item) =>
    renderHook(() => useItemClaim(target), { wrapper: wrapper.Wrapper })

  it("doesn't fetch claims for guests", () => {
    wrapper.store.set(setSessionUserAtom, null)
    const { result } = render()
    expect(result.current.state).toBe('guest')
    expect(claimsService.listMyClaims).not.toHaveBeenCalled()
  })

  it('sends a claim and then shows it as active', async () => {
    const sent = claim()
    claimsService.listMyClaims
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([sent])
    claimsService.createClaim.mockResolvedValue(sent)

    const { result } = render()
    await waitFor(() => expect(result.current.state).toBe('available'))

    await act(() => result.current.submit('It has my student card inside.'))
    expect(claimsService.createClaim).toHaveBeenCalledWith(item.id, {
      message: 'It has my student card inside.',
      recovery_case_id: null,
    })
    await waitFor(() => expect(result.current.state).toBe('active'))
    expect(result.current.activeClaim).toEqual(sent)
  })

  it('can link the claim to a lost item report', async () => {
    claimsService.listMyClaims.mockResolvedValue([])
    claimsService.createClaim.mockResolvedValue(claim())
    const { result } = render()
    await waitFor(() => expect(result.current.state).toBe('available'))
    await act(() => result.current.submit('It has my student card inside.', 5))
    expect(claimsService.createClaim).toHaveBeenCalledWith(item.id, {
      message: 'It has my student card inside.',
      recovery_case_id: 5,
    })
  })

  it('withdraws the pending claim and allows claiming again', async () => {
    const pending = claim({ id: 7 })
    claimsService.listMyClaims
      .mockResolvedValueOnce([pending])
      .mockResolvedValueOnce([])
    claimsService.withdrawClaim.mockResolvedValue(undefined)

    const { result } = render()
    await waitFor(() => expect(result.current.canWithdraw).toBe(true))

    await act(() => result.current.withdraw())
    expect(claimsService.withdrawClaim.mock.calls[0][0]).toBe(7)
    await waitFor(() => expect(result.current.state).toBe('available'))
  })

  it('refuses actions the state does not allow, without calling the API', async () => {
    claimsService.listMyClaims.mockResolvedValue([])
    const { result } = render({ ...item, status: 'returned' })
    await waitFor(() => expect(result.current.state).toBe('closed'))

    await expect(result.current.submit('hello there friend')).rejects.toThrow()
    await expect(result.current.withdraw()).rejects.toThrow()
    expect(claimsService.createClaim).not.toHaveBeenCalled()
    expect(claimsService.withdrawClaim).not.toHaveBeenCalled()
  })

  it('surfaces a load error and recovers on retry', async () => {
    claimsService.listMyClaims
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([])
    const { result } = render()
    await waitFor(() => expect(result.current.state).toBe('error'))
    expect(result.current.error.message).toBe('offline')

    await act(() => result.current.retry())
    await waitFor(() => expect(result.current.state).toBe('available'))
  })
})
