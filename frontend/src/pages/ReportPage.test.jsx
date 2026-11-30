import { MemoryRouter, Route, Routes } from 'react-router'

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StatusCodes } from 'http-status-codes'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as claimsService from '../services/claims.service'
import * as casesService from '../services/recoveryCases.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { NewReportPage } from './ReportFormPage'
import { ReportPage } from './ReportPage'

vi.mock('../services/recoveryCases.service')
vi.mock('../services/claims.service')

const foundItem = (id, title) => ({
  id,
  title,
  description: 'Leather wallet with a bus card inside.',
  category: 'wallets',
  location: 'Main library entrance',
  found_on: '2026-11-20',
  image_url: null,
  status: 'open',
  finder_id: 9,
  created_at: '2026-11-20T10:00:00Z',
})

const baseReport = {
  id: 7,
  title: 'Black leather wallet',
  description: 'Bus card and student ID inside.',
  category: 'wallets',
  location: 'Main library',
  lost_on: '2026-11-19',
  closed_at: null,
  created_at: '2026-11-19T18:00:00Z',
  updated_at: '2026-11-19T18:00:00Z',
}
const searching = {
  ...baseReport,
  status: 'searching',
  active_claim: null,
  claims: [],
}
const pendingClaim = {
  id: 31,
  status: 'pending',
  message: 'It has my student card inside.',
  created_at: '2026-11-21T09:00:00Z',
  item: foundItem(101, 'Black wallet'),
  finder_email: null,
}
const claimed = {
  ...baseReport,
  status: 'claimed',
  active_claim: pendingClaim,
  claims: [pendingClaim],
}
const approvedClaim = {
  ...pendingClaim,
  status: 'approved',
  finder_email: 'finder@example.com',
}
const recovered = {
  ...baseReport,
  status: 'recovered',
  active_claim: approvedClaim,
  claims: [approvedClaim],
}
const MATCHES = [
  {
    item: foundItem(101, 'Black wallet'),
    score: 90,
    reasons: [
      'Same category',
      'Found 1 day(s) later',
      'Found near Main library entrance',
    ],
    already_claimed: false,
  },
  {
    item: foundItem(102, 'Card holder'),
    score: 45,
    reasons: ['Same category'],
    already_claimed: false,
  },
]

function renderAt(url) {
  const { Wrapper, store } = createWrapper()
  store.set(setSessionUserAtom, { id: 1, email: 'ann@example.com' })
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/reports" element={<h1>Reports list</h1>} />
          <Route path="/reports/new" element={<NewReportPage />} />
          <Route path="/reports/:id" element={<ReportPage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}

const matchCard = (title) =>
  screen.getByRole('link', { name: title }).closest('li')

describe('ReportPage workflow', () => {
  beforeEach(() => {
    casesService.listCaseMatches.mockResolvedValue(MATCHES)
  })

  it('shows ranked matches with scores and reasons', async () => {
    casesService.getRecoveryCaseById.mockResolvedValue(searching)
    renderAt('/reports/7')

    expect(
      await screen.findByRole('heading', { name: searching.title }),
    ).toBeTruthy()
    expect(screen.getByText('Searching')).toBeTruthy()
    await screen.findByRole('link', { name: 'Black wallet' })
    expect(casesService.listCaseMatches.mock.calls[0][0]).toBe('7')

    const best = within(matchCard('Black wallet'))
    expect(best.getByText('Strong match · 90%')).toBeTruthy()
    expect(best.getByRole('meter').getAttribute('aria-valuenow')).toBe('90')
    expect(best.getByText('Found near Main library entrance')).toBeTruthy()
    expect(
      within(matchCard('Card holder')).getByText('Weak match · 45%'),
    ).toBeTruthy()
  })

  it('claims a match, and the report moves to "claim sent"', async () => {
    casesService.getRecoveryCaseById
      .mockResolvedValueOnce(searching)
      .mockResolvedValue(claimed)
    casesService.listCaseMatches
      .mockResolvedValueOnce(MATCHES)
      .mockResolvedValue([{ ...MATCHES[0], already_claimed: true }, MATCHES[1]])
    casesService.claimFromCase.mockResolvedValue({ id: 31 })
    renderAt('/reports/7')

    await screen.findByRole('link', { name: 'Black wallet' })
    const card = within(matchCard('Black wallet'))
    fireEvent.click(card.getByRole('button', { name: 'This is mine' }))

    // Validation runs before anything is sent.
    fireEvent.click(card.getByRole('button', { name: 'Send claim' }))
    expect(await card.findByText(/10\+ characters/)).toBeTruthy()
    expect(casesService.claimFromCase).not.toHaveBeenCalled()

    fireEvent.change(card.getByLabelText('Why is this yours?'), {
      target: { value: 'It has my student card inside.' },
    })
    fireEvent.click(card.getByRole('button', { name: 'Send claim' }))

    await waitFor(() =>
      expect(casesService.claimFromCase).toHaveBeenCalledWith('7', {
        item_id: 101,
        message: 'It has my student card inside.',
      }),
    )
    // Server state is refetched and shown.
    expect(await screen.findByText('Claim sent')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Your claim' })).toBeTruthy()
    expect(
      screen.getByText('You already have a claim on this item.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'This is mine' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Withdraw claim' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /stop/i })).toBeNull()
  })

  it('withdrawing the claim puts the report back to searching', async () => {
    casesService.getRecoveryCaseById
      .mockResolvedValueOnce(claimed)
      .mockResolvedValue(searching)
    claimsService.withdrawClaim.mockResolvedValue(undefined)
    renderAt('/reports/7')

    fireEvent.click(
      await screen.findByRole('button', { name: 'Withdraw claim' }),
    )
    await waitFor(() =>
      expect(claimsService.withdrawClaim.mock.calls[0][0]).toBe(31),
    )
    expect(await screen.findByText('Searching')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Your claim' })).toBeNull()
    expect(
      await screen.findAllByRole('button', { name: 'This is mine' }),
    ).toHaveLength(2)
  })

  it('a recovered report shows the finder contact and no further actions', async () => {
    casesService.getRecoveryCaseById.mockResolvedValue(recovered)
    renderAt('/reports/7')

    expect(
      await screen.findByRole('heading', { name: 'Recovered item' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: /finder@example.com/ }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('heading', { name: 'Possible matches' }),
    ).toBeNull()
    expect(screen.queryByRole('link', { name: /edit/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /withdraw/i })).toBeNull()
    expect(casesService.listCaseMatches).not.toHaveBeenCalled()
  })

  it('closes and reopens a report', async () => {
    casesService.getRecoveryCaseById.mockResolvedValue(searching)
    casesService.updateRecoveryCase
      .mockResolvedValueOnce({ ...searching, status: 'closed', closed_at: 'x' })
      .mockResolvedValueOnce(searching)
    renderAt('/reports/7')

    fireEvent.click(await screen.findByRole('button', { name: /stop/i }))
    await waitFor(() =>
      expect(casesService.updateRecoveryCase).toHaveBeenCalledWith('7', {
        closed: true,
      }),
    )
    expect(await screen.findByText('Closed')).toBeTruthy()
    expect(
      screen.queryByRole('heading', { name: 'Possible matches' }),
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /reopen/i }))
    await waitFor(() =>
      expect(casesService.updateRecoveryCase).toHaveBeenLastCalledWith('7', {
        closed: false,
      }),
    )
    expect(await screen.findByText('Searching')).toBeTruthy()
  })

  it('shows a not-found state for unknown or private reports', async () => {
    casesService.getRecoveryCaseById.mockRejectedValue(
      Object.assign(new Error('Lost item report not found'), {
        status: StatusCodes.NOT_FOUND,
      }),
    )
    renderAt('/reports/999')
    expect(await screen.findByText('Report not found')).toBeTruthy()
  })
})

describe('NewReportPage', () => {
  it('creates a report and opens it', async () => {
    casesService.createRecoveryCase.mockResolvedValue(searching)
    casesService.getRecoveryCaseById.mockResolvedValue(searching)
    casesService.listCaseMatches.mockResolvedValue(MATCHES)
    renderAt('/reports/new')

    fireEvent.change(screen.getByLabelText('What did you lose?'), {
      target: { value: 'Black leather wallet' },
    })
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'wallets' },
    })
    fireEvent.change(screen.getByLabelText('When did you lose it?'), {
      target: { value: '2026-11-19' },
    })
    fireEvent.change(screen.getByLabelText('Where did you lose it?'), {
      target: { value: 'Main library' },
    })
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Bus card and student ID inside.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Find matches' }))

    await waitFor(() =>
      expect(casesService.createRecoveryCase.mock.calls[0][0]).toEqual({
        title: 'Black leather wallet',
        category: 'wallets',
        lost_on: '2026-11-19',
        location: 'Main library',
        description: 'Bus card and student ID inside.',
      }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Possible matches' }),
    ).toBeTruthy()
  })

  it('validates before sending', async () => {
    renderAt('/reports/new')
    fireEvent.click(screen.getByRole('button', { name: 'Find matches' }))
    expect(await screen.findByText('At least 3 characters')).toBeTruthy()
    expect(screen.getByText('Pick a category')).toBeTruthy()
    expect(casesService.createRecoveryCase).not.toHaveBeenCalled()
  })
})
