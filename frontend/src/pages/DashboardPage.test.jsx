import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'

import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as claimsService from '../services/claims.service'
import * as itemsService from '../services/items.service'
import * as profileService from '../services/profile.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { DashboardPage } from './DashboardPage'

vi.mock('../services/claims.service')
vi.mock('../services/items.service')
vi.mock('../services/profile.service')

const DASHBOARD = {
  stats: {
    items_found: 4,
    items_open: 3,
    items_returned: 1,
    return_rate: 0.25,
    claims_to_review: 3,
    claims_sent: 5,
    claims_pending: 2,
    claims_approved: 1,
    active_reports: 2,
  },
  found_by_category: [
    { category: 'wallets', open: 2, returned: 1, total: 3 },
    { category: 'keys', open: 1, returned: 0, total: 1 },
  ],
  found_by_month: [
    { month: '2026-06', count: 0 },
    { month: '2026-07', count: 1 },
    { month: '2026-08', count: 0 },
    { month: '2026-09', count: 0 },
    { month: '2026-10', count: 1 },
    { month: '2026-11', count: 2 },
  ],
  my_claims_by_status: [
    { status: 'pending', count: 2 },
    { status: 'approved', count: 1 },
    { status: 'rejected', count: 2 },
  ],
  to_review: [
    {
      item_id: 7,
      title: 'Black wallet',
      pending_claims: 2,
      oldest_claim_at: '2026-11-20T10:00:00Z',
    },
    {
      item_id: 9,
      title: 'Key ring',
      pending_claims: 1,
      oldest_claim_at: '2026-11-22T10:00:00Z',
    },
  ],
}

const item = (id, title, category, status) => ({
  id,
  title,
  description: 'x',
  category,
  location: 'Library',
  found_on: '2026-11-20',
  status,
  image_url: null,
  finder_id: 1,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
})

const claim = (id, status) => ({
  id,
  status,
  message: 'mine',
  finder_email: null,
  created_at: '2026-11-20T10:00:00Z',
  item: item(100 + id, `Claimed thing ${id}`, 'bags', 'open'),
})

const current = { location: null }
function LocationProbe() {
  const location = useLocation()
  useEffect(() => {
    current.location = location
  }, [location])
  return null
}

function renderPage(url = '/dashboard') {
  const { Wrapper, store } = createWrapper()
  store.set(setSessionUserAtom, { id: 1, email: 'ann@example.com' })
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[url]}>
        <DashboardPage />
        <LocationProbe />
      </MemoryRouter>
    </Wrapper>,
  )
}

beforeEach(() => {
  profileService.getDashboard.mockResolvedValue(DASHBOARD)
  itemsService.listMyItems.mockImplementation(({ category, status } = {}) => {
    const all = [
      item(7, 'Black wallet', 'wallets', 'open'),
      item(8, 'Brown wallet', 'wallets', 'returned'),
      item(9, 'Key ring', 'keys', 'open'),
    ].filter(
      (i) =>
        (!category || i.category === category) &&
        (!status || i.status === status),
    )
    return Promise.resolve({
      items: all,
      total: all.length,
      limit: 50,
      offset: 0,
    })
  })
  claimsService.listMyClaims.mockResolvedValue([
    claim(1, 'pending'),
    claim(2, 'approved'),
    claim(3, 'rejected'),
  ])
})

describe('DashboardPage', () => {
  it('shows four statistics from the dashboard data, each linking to records', async () => {
    renderPage()
    const found = (await screen.findByText('Items found')).closest('a')
    expect(found.textContent).toContain('4')
    expect(found.textContent).toContain('1 returned · 25% return rate')
    expect(found.getAttribute('href')).toBe('/dashboard#records')

    const review = screen.getByText('Claims to review').closest('a')
    expect(review.textContent).toContain('3')
    expect(review.textContent).toContain('On 2 items')
    expect(review.getAttribute('href')).toBe('/dashboard#to-review')

    const claims = screen
      .getByText('My claims', { selector: 'span' })
      .closest('a')
    expect(claims.textContent).toContain('5')
    expect(claims.textContent).toContain('1 approved · 2 pending')
    expect(claims.getAttribute('href')).toBe('/dashboard?tab=claims#records')

    const reports = screen.getByText('Active lost item reports').closest('a')
    expect(reports.textContent).toContain('2')
    expect(reports.getAttribute('href')).toBe('/reports')
  })

  it('shows the category, claim status and monthly breakdowns', async () => {
    renderPage()
    const categories = (
      await screen.findByRole('heading', { name: 'Found items by category' })
    ).closest('section')
    expect(categories.textContent).toContain('items: 2 open, 1 returned')
    const wallets = within(categories).getByRole('link', { name: /Wallets/ })
    expect(wallets.getAttribute('href')).toBe(
      '/dashboard?category=wallets#records',
    )

    const statuses = screen
      .getByRole('heading', { name: 'My claims by status' })
      .closest('section')
    const approved = within(statuses).getByRole('link', { name: /Approved/ })
    expect(approved.getAttribute('href')).toBe(
      '/dashboard?tab=claims&status=approved#records',
    )
    expect(approved.textContent).toContain('20%')

    const months = screen.getByRole('list', { name: 'Items found per month' })
    expect(within(months).getAllByRole('listitem')).toHaveLength(6)
    expect(months.textContent).toContain('2 items found in November 2026')
  })

  it('links each item waiting for review to its page', async () => {
    renderPage()
    const section = (
      await screen.findByRole('heading', { name: 'Waiting for your review' })
    ).closest('section')
    const links = within(section).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/items/7',
      '/items/9',
    ])
    expect(links[0].textContent).toContain('2 pending claims')
  })

  it('filters my found items by the category in the URL', async () => {
    renderPage('/dashboard?category=wallets')
    expect(await screen.findByText('Brown wallet')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Key ring' })).toBeNull()
    expect(itemsService.listMyItems).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'wallets', status: undefined }),
    )

    fireEvent.click(screen.getByRole('link', { name: 'Returned' }))
    expect(current.location.search).toBe('?status=returned&category=wallets')
    await screen.findByText('1 item')
    expect(screen.queryByRole('heading', { name: 'Black wallet' })).toBeNull()

    fireEvent.click(
      screen.getByRole('link', { name: 'Remove filter: Wallets & cards' }),
    )
    expect(current.location.search).toBe('?status=returned')
  })

  it('filters my claims by status and ignores unknown values', async () => {
    renderPage('/dashboard?tab=claims&status=approved')
    expect(await screen.findByText('Claimed thing 2')).toBeTruthy()
    expect(screen.queryByText('Claimed thing 1')).toBeNull()

    fireEvent.click(screen.getByRole('link', { name: 'All' }))
    expect(await screen.findByText('Claimed thing 1')).toBeTruthy()
    expect(screen.getByText('3 claims')).toBeTruthy()
  })

  it('treats an unknown status as no filter', async () => {
    renderPage('/dashboard?status=lost&category=boats')
    expect(await screen.findByText('3 items')).toBeTruthy()
    expect(itemsService.listMyItems).toHaveBeenCalledWith(
      expect.objectContaining({ category: undefined, status: undefined }),
    )
  })
})
