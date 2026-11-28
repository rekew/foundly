import { describe, expect, it } from 'vitest'

import { getCaseActions, getCaseStep, matchStrength } from './caseStatus'

const report = (status, activeStatus) => ({
  status,
  active_claim: activeStatus ? { id: 1, status: activeStatus } : null,
})

describe('getCaseActions', () => {
  it('searching: can claim, edit and close', () => {
    expect(getCaseActions(report('searching'))).toEqual({
      canClaim: true,
      canEdit: true,
      canClose: true,
      canReopen: false,
      canWithdraw: false,
      canDelete: true,
      showMatches: true,
    })
  })

  it('claimed: can withdraw, but not claim again or close', () => {
    expect(getCaseActions(report('claimed', 'pending'))).toMatchObject({
      canClaim: false,
      canClose: false,
      canWithdraw: true,
      showMatches: true,
    })
  })

  it('recovered: final, nothing but delete', () => {
    expect(getCaseActions(report('recovered', 'approved'))).toMatchObject({
      canClaim: false,
      canEdit: false,
      canClose: false,
      canReopen: false,
      canWithdraw: false,
      canDelete: true,
      showMatches: false,
    })
  })

  it('closed: can reopen, matches hidden', () => {
    expect(getCaseActions(report('closed'))).toMatchObject({
      canClaim: false,
      canReopen: true,
      canClose: false,
      showMatches: false,
    })
  })
})

describe('getCaseStep', () => {
  it('maps statuses to progress steps', () => {
    expect(
      ['searching', 'claimed', 'recovered', 'closed'].map(getCaseStep),
    ).toEqual([0, 1, 2, -1])
  })
})

describe('matchStrength', () => {
  it('buckets scores', () => {
    expect([90, 75, 74, 55, 54, 0].map((s) => matchStrength(s).label)).toEqual([
      'Strong match',
      'Strong match',
      'Possible match',
      'Possible match',
      'Weak match',
      'Weak match',
    ])
  })
})
