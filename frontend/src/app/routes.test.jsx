import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StatusCodes } from 'http-status-codes'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { AuthSync } from '../features/auth/AuthSync'
import * as authService from '../services/auth.service'
import * as claimsService from '../services/claims.service'
import * as itemsService from '../services/items.service'
import * as profileService from '../services/profile.service'
import * as casesService from '../services/recoveryCases.service'
import { createWrapper } from '../test/utils'

vi.mock('../services/auth.service')
vi.mock('../services/items.service')
vi.mock('../services/claims.service')
vi.mock('../services/profile.service')
vi.mock('../services/recoveryCases.service')

const ann = {
  id: 1,
  email: 'ann@example.com',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
}
const notFound = () =>
  Object.assign(new Error('Not found'), { status: StatusCodes.NOT_FOUND })
const unauthorized = () =>
  Object.assign(new Error('Not authenticated'), {
    status: StatusCodes.UNAUTHORIZED,
  })

const ITEM = {
  id: 5,
  title: 'Black wallet',
  description: 'Leather wallet with a bus card.',
  category: 'wallets',
  location: 'Main library',
  found_on: '2026-11-20',
  image_url: null,
  status: 'open',
  finder_id: 1,
  created_at: '2026-11-20T10:00:00Z',
}
const REPORT = {
  id: 7,
  title: 'Lost blue scarf',
  description: 'Knitted, handmade.',
  category: 'clothing',
  location: 'Gym',
  lost_on: '2026-11-19',
  status: 'searching',
  closed_at: null,
  created_at: '2026-11-19T10:00:00Z',
  updated_at: '2026-11-19T10:00:00Z',
  active_claim: null,
  claims: [],
}

const current = { location: null }
function LocationProbe() {
  const location = useLocation()
  useEffect(() => {
    current.location = location
  }, [location])
  return null
}

function visit(url) {
  const { Wrapper } = createWrapper()
  return render(
    <Wrapper>
      <AuthSync />
      <MemoryRouter initialEntries={[url]}>
        <App />
        <LocationProbe />
      </MemoryRouter>
    </Wrapper>,
  )
}

const signedIn = () => authService.getCurrentUser.mockResolvedValue(ann)
const signedOut = () =>
  authService.getCurrentUser.mockRejectedValue(unauthorized())

beforeEach(() => {
  const page = { items: [ITEM], total: 1, limit: 12, offset: 0 }
  itemsService.listItems.mockResolvedValue(page)
  itemsService.listMyItems.mockResolvedValue(page)
  itemsService.getItemById.mockImplementation(async (id) => {
    if (String(id) === '5') return ITEM
    throw notFound()
  })
  claimsService.listMyClaims.mockResolvedValue([])
  claimsService.listItemClaims.mockResolvedValue([])
  casesService.listRecoveryCases.mockResolvedValue([REPORT])
  casesService.getRecoveryCaseById.mockImplementation(async (id) => {
    if (String(id) === '7') return REPORT
    throw notFound()
  })
  casesService.listCaseMatches.mockResolvedValue([])
  profileService.getPreferences.mockResolvedValue({
    page_size: 12,
    card_density: 'comfortable',
    updated_at: null,
  })
  profileService.listSavedItems.mockResolvedValue([])
  profileService.getProfile.mockResolvedValue({
    id: 1,
    email: 'ann@example.com',
    member_since: '2026-01-01T00:00:00Z',
    stats: {
      items_found: 1,
      items_returned: 0,
      claims_sent: 0,
      claims_pending: 0,
      claims_approved: 0,
      reports_searching: 1,
      reports_claimed: 0,
      reports_recovered: 0,
      reports_closed: 0,
      saved_items: 0,
    },
  })
})

describe('lazy loading', () => {
  // Runs first: React.lazy caches a page once loaded, so later visits to the
  // same page in this file render without the fallback.
  it('shows the page fallback while a lazy page loads, then the page', async () => {
    signedOut()
    visit('/about')
    expect(screen.getByRole('status').textContent).toMatch(/Loading page/)
    expect(
      await screen.findByRole('heading', { name: 'About Foundly' }),
    ).toBeTruthy()
    // The layout stays on screen around the lazy page.
    expect(screen.getByRole('link', { name: 'Foundly' })).toBeTruthy()
  })
})

describe('direct navigation', () => {
  it.each([
    ['/', /Lost something\? Someone may have already found it/],
    ['/items', 'Found items'],
    ['/about', 'About Foundly'],
    ['/login', 'Log in to Foundly'],
    ['/register', 'Create your account'],
    ['/items/5', 'Black wallet'],
  ])('guest opens %s', async (url, heading) => {
    signedOut()
    visit(url)
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }),
    ).toBeTruthy()
    expect(current.location.pathname).toBe(url)
  })

  it.each([
    ['/dashboard', 'Dashboard'],
    ['/profile', 'ann@example.com'],
    ['/reports', 'My lost items'],
    ['/reports/new', 'Report a lost item'],
    ['/reports/7', 'Lost blue scarf'],
    ['/reports/7/edit', 'Edit report'],
    ['/items/new', 'Report a found item'],
    ['/items/5/edit', 'Edit listing'],
  ])('signed-in user opens %s', async (url, heading) => {
    signedIn()
    visit(url)
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }),
    ).toBeTruthy()
    expect(current.location.pathname).toBe(url)
  })

  it.each([
    '/dashboard',
    '/profile',
    '/reports',
    '/reports/new',
    '/reports/7',
    '/items/new',
  ])('guest opening %s is sent to login and kept the target', async (url) => {
    signedOut()
    visit(url)
    await screen.findByRole('heading', { name: 'Log in to Foundly' })
    expect(current.location.pathname).toBe('/login')
    expect(new URLSearchParams(current.location.search).get('next')).toBe(url)
  })

  it('keeps query parameters on direct navigation', async () => {
    signedOut()
    visit('/items?q=wallet&category=wallets&sort=title&order=asc')
    await screen.findByRole('heading', { level: 1, name: 'Found items' })
    await waitFor(() => expect(itemsService.listItems).toHaveBeenCalled())
    expect(itemsService.listItems.mock.calls[0][0]).toMatchObject({
      q: 'wallet',
      category: 'wallets',
      sort: 'title',
      order: 'asc',
    })
  })

  it('sends old home-page search links to the items list', async () => {
    signedOut()
    visit('/?q=wallet&category=wallets')
    await screen.findByRole('heading', { level: 1, name: 'Found items' })
    expect(current.location.pathname).toBe('/items')
    expect(current.location.search).toBe('?q=wallet&category=wallets')
    await waitFor(() =>
      expect(itemsService.listItems).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'wallet', category: 'wallets' }),
      ),
    )
  })
})

describe('404', () => {
  it.each([
    '/nope',
    '/items/5/oops',
    '/reports/7/edit/extra',
    '/about-us',
    '/profile/settings',
  ])('%s shows the not-found page inside the layout', async (url) => {
    signedIn()
    visit(url)
    expect(await screen.findByText('This page got lost')).toBeTruthy()
    expect(current.location.pathname).toBe(url) // URL is left as typed
    expect(screen.getByRole('banner')).toBeTruthy()
  })

  it('links back home', async () => {
    signedOut()
    visit('/definitely-not-a-page')
    fireEvent.click(
      await screen.findByRole('link', { name: 'Back to Foundly' }),
    )
    await screen.findByRole('heading', {
      name: /Lost something\? Someone may have already found it/,
    })
    expect(current.location.pathname).toBe('/')
  })

  it.each([
    ['/items/999', 'Item not found'],
    ['/reports/999', 'Report not found'],
    ['/items/999/edit', 'This page got lost'],
  ])('%s: valid route, missing record', async (url, message) => {
    signedIn()
    visit(url)
    expect(await screen.findByText(message)).toBeTruthy()
  })
})

describe('narrow-screen menu', () => {
  it('opens with the main links and closes after navigating', async () => {
    signedIn()
    visit('/about')
    await screen.findByRole('link', { name: 'Your profile' })
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)
    const menu = document.getElementById('mobile-menu')
    expect(menu).toBeTruthy()
    expect(
      [...menu.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ).toEqual(['/items', '/about', '/reports', '/dashboard'])

    fireEvent.click(menu.querySelector('a[href="/dashboard"]'))
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(document.getElementById('mobile-menu')).toBeNull()
    expect(
      screen
        .getByRole('button', { name: 'Open menu' })
        .getAttribute('aria-expanded'),
    ).toBe('false')
  })
})
