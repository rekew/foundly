import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import * as claimsService from '../../services/claims.service'
import { createWrapper } from '../../test/utils'
import { ItemClaimsPanel } from './ItemClaimsPanel'

vi.mock('../../services/claims.service')

describe('ItemClaimsPanel', () => {
  it("shows the finder the owner's lost item report next to the claim", async () => {
    claimsService.listItemClaims.mockResolvedValue([
      {
        id: 1,
        item_id: 10,
        claimant_id: 2,
        recovery_case_id: 7,
        message: 'It has my student card inside.',
        status: 'pending',
        created_at: '2026-11-21T09:00:00Z',
        claimant_email: 'ann@example.com',
        recovery_case: {
          id: 7,
          title: 'Black leather wallet',
          description: 'Bus card and student ID inside.',
          location: 'Main library',
          lost_on: '2026-11-19',
        },
      },
      {
        id: 2,
        item_id: 10,
        claimant_id: 3,
        recovery_case_id: null,
        message: 'Pretty sure this is mine.',
        status: 'pending',
        created_at: '2026-11-21T10:00:00Z',
        claimant_email: 'bob@example.com',
        recovery_case: null,
      },
    ])
    const { Wrapper } = createWrapper()
    render(
      <Wrapper>
        <ItemClaimsPanel item={{ id: 10, status: 'open' }} />
      </Wrapper>,
    )

    expect(
      await screen.findByText('Their lost item report: Black leather wallet'),
    ).toBeTruthy()
    expect(screen.getByText('Bus card and student ID inside.')).toBeTruthy()
    expect(screen.getByText(/Main library/)).toBeTruthy()
    expect(screen.getAllByText(/Their lost item report/)).toHaveLength(1)
  })
})
