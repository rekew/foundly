import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as casesService from '../services/recoveryCases.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { ReportsPage } from './ReportsPage'

vi.mock('../services/recoveryCases.service')

const report = (id, title, status, extra = {}) => ({
  id,
  title,
  description: `${title} description`,
  category: 'wallets',
  location: id === 3 ? 'Gym hall' : 'Main library',
  lost_on: '2026-11-19',
  status,
  closed_at: status === 'closed' ? '2026-11-20T00:00:00Z' : null,
  created_at: '2026-11-19T10:00:00Z',
  updated_at: '2026-11-19T10:00:00Z',
  active_claim: null,
  claims: [],
  ...extra,
})
const REPORTS = [
  report(1, 'Black wallet', 'searching'),
  report(2, 'Car keys', 'claimed', {
    active_claim: {
      id: 9,
      status: 'pending',
      item: { id: 50, title: 'Key ring' },
    },
  }),
  report(3, 'Blue scarf', 'closed'),
  report(4, 'Laptop sleeve', 'recovered', {
    active_claim: {
      id: 10,
      status: 'approved',
      item: { id: 51, title: 'Grey sleeve' },
    },
  }),
]

const current = { location: null }
function LocationProbe() {
  const location = useLocation()
  useEffect(() => {
    current.location = location
  }, [location])
  return null
}

function renderPage(url = '/reports') {
  const { Wrapper, store } = createWrapper()
  store.set(setSessionUserAtom, { id: 1, email: 'ann@example.com' })
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[url]}>
        <ReportsPage />
        <LocationProbe />
      </MemoryRouter>
    </Wrapper>,
  )
}

const rows = () =>
  screen
    .getAllByRole('listitem')
    .map((li) => within(li).getAllByRole('link')[0].textContent)
const row = (title) => screen.getByRole('link', { name: title }).closest('li')

describe('ReportsPage (lost item report management)', () => {
  beforeEach(() => {
    casesService.listRecoveryCases.mockResolvedValue(REPORTS)
  })

  it('filters by status with counts, keeping the filter in the URL', async () => {
    renderPage()
    await screen.findByText('Black wallet')
    expect(rows()).toHaveLength(4)
    expect(screen.getByRole('button', { name: 'Searching (1)' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'All (4)' })
        .getAttribute('aria-pressed'),
    ).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Closed (1)' }))
    expect(rows()).toEqual(['Blue scarf'])
    expect(current.location.search).toBe('?status=closed')
  })

  it('restores filter and search from the URL and searches location too', async () => {
    renderPage('/reports?q=gym')
    await screen.findByText('Blue scarf')
    expect(rows()).toEqual(['Blue scarf'])
    expect(screen.getByLabelText('Search your reports').value).toBe('gym')

    fireEvent.change(screen.getByLabelText('Search your reports'), {
      target: { value: 'nothing-matches' },
    })
    expect(screen.getByText('No reports match')).toBeTruthy()
  })

  it('offers only the actions each status allows', async () => {
    renderPage()
    await screen.findByText('Black wallet')
    const actions = (title) =>
      within(row(title))
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label').split(' ')[0])
        .concat(
          within(row(title))
            .queryAllByRole('link', { name: /^Edit/ })
            .map(() => 'Edit'),
        )
        .sort()
    expect(actions('Black wallet')).toEqual(['Close', 'Delete', 'Edit'])
    expect(actions('Car keys')).toEqual(['Delete', 'Edit']) // pending claim: can't close
    expect(actions('Blue scarf')).toEqual(['Delete', 'Edit', 'Reopen'])
    expect(actions('Laptop sleeve')).toEqual(['Delete']) // recovered is final
    expect(within(row('Car keys')).getByText('Claimed: Key ring')).toBeTruthy()
  })

  it('closes, reopens and deletes from the list', async () => {
    casesService.updateRecoveryCase.mockImplementation(async (id, { closed }) =>
      report(Number(id), 'x', closed ? 'closed' : 'searching'),
    )
    casesService.deleteRecoveryCase.mockResolvedValue(undefined)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    await screen.findByText('Black wallet')

    fireEvent.click(screen.getByRole('button', { name: 'Close Black wallet' }))
    await waitFor(() =>
      expect(casesService.updateRecoveryCase).toHaveBeenCalledWith(1, {
        closed: true,
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reopen Blue scarf' }))
    await waitFor(() =>
      expect(casesService.updateRecoveryCase).toHaveBeenCalledWith(3, {
        closed: false,
      }),
    )

    casesService.listRecoveryCases.mockResolvedValue(
      REPORTS.filter((r) => r.id !== 4),
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Laptop sleeve' }),
    )
    expect(window.confirm).toHaveBeenCalled()
    await waitFor(() =>
      expect(casesService.deleteRecoveryCase.mock.calls[0][0]).toBe(4),
    )
    await waitFor(() => expect(screen.queryByText('Laptop sleeve')).toBeNull())
  })

  it('does nothing when delete is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPage()
    await screen.findByText('Black wallet')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Black wallet' }))
    expect(casesService.deleteRecoveryCase).not.toHaveBeenCalled()
  })

  it('shows the empty state for a new user', async () => {
    casesService.listRecoveryCases.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('No lost items reported')).toBeTruthy()
  })
})
