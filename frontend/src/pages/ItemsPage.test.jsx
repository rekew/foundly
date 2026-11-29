import { useEffect } from 'react'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router'

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as itemsService from '../services/items.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { ItemsPage } from './ItemsPage'

vi.mock('../services/items.service')

const router = { location: null, navigate: null }
function RouterProbe() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    router.location = location
    router.navigate = navigate
  }, [location, navigate])
  return null
}

const urlParams = () =>
  Object.fromEntries(new URLSearchParams(router.location.search))

function makeItem(id, title) {
  return {
    id,
    title,
    description: 'A thing someone found and handed in.',
    category: 'other',
    location: 'Main library',
    found_on: '2026-11-01',
    image_url: null,
    status: 'open',
    finder_id: 1,
    created_at: '2026-11-01T10:00:00Z',
  }
}
const pageOf = (titles, total = titles.length) => ({
  items: titles.map((t, i) => makeItem(i + 1, t)),
  total,
  limit: 12,
  offset: 0,
})

function renderItems(url = '/items') {
  // Match the app's real staleTime so cache behaviour is realistic.
  const { Wrapper, store } = createWrapper({ queries: { staleTime: 30_000 } })
  store.set(setSessionUserAtom, null)
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/items"
            element={
              <>
                <ItemsPage />
                <RouterProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}

/** Params of every `GET /items` call so far, without the AbortSignal. */
const apiCalls = () =>
  itemsService.listItems.mock.calls.map(([{ signal: _signal, ...params }]) =>
    Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined),
    ),
  )
const lastCall = () => apiCalls().at(-1)

const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const searchBox = () =>
  screen.getByRole('searchbox', { name: /search found items/i })
const control = (name) => screen.getByLabelText(name)
const titlesShown = () =>
  screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)

const DEFAULT_QUERY = {
  status: 'open',
  sort: 'found_on',
  order: 'desc',
  limit: 12,
  offset: 0,
}

describe('ItemsPage search and filters', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    itemsService.listItems.mockResolvedValue(pageOf(['Wallet']))
  })
  afterEach(() => vi.useRealTimers())

  describe('refresh', () => {
    it('restores every control and the request from the URL', async () => {
      itemsService.listItems.mockResolvedValue(pageOf(['Wallet'], 100))
      renderItems(
        '/items?q=wallet&category=keys&status=all&location=gym&from=2026-01-01' +
          '&to=2026-02-01&photo=yes&sort=title&order=asc&page=2&limit=24',
      )
      await tick()

      expect(apiCalls()).toEqual([
        {
          q: 'wallet',
          category: 'keys',
          location: 'gym',
          found_from: '2026-01-01',
          found_to: '2026-02-01',
          has_image: true,
          sort: 'title',
          order: 'asc',
          limit: 24,
          offset: 24,
        },
      ])
      expect(searchBox().value).toBe('wallet')
      expect(control('Location').value).toBe('gym')
      expect(control('Found from').value).toBe('2026-01-01')
      expect(control('Found to').value).toBe('2026-02-01')
      expect(control('Photo').value).toBe('yes')
      expect(control('Sort by').value).toBe('title:asc')
      expect(control('Per page').value).toBe('24')
      expect(
        screen.getByRole('button', { name: /keys/i, pressed: true }),
      ).toBeTruthy()
      expect(
        screen.getByRole('button', { name: 'All', pressed: true }),
      ).toBeTruthy()
    })

    it('ignores invalid URL values and requests the defaults', async () => {
      renderItems(
        '/items?category=spaceship&sort=price&page=-1&limit=999&photo=maybe',
      )
      await tick()
      expect(apiCalls()).toEqual([DEFAULT_QUERY])
      expect(control('Sort by').value).toBe('found_on:desc')
    })
  })

  describe('controls update the URL and the request', () => {
    it('applies each filter, resets to page 1, and pushes history', async () => {
      renderItems('/items?page=3')
      await tick()

      fireEvent.click(screen.getByRole('button', { name: /bags/i }))
      await tick()
      expect(urlParams()).toEqual({ category: 'bags' })

      fireEvent.click(screen.getByRole('button', { name: 'Returned' }))
      fireEvent.change(control('Found from'), {
        target: { value: '2026-10-01' },
      })
      fireEvent.change(control('Found to'), { target: { value: '2026-10-31' } })
      fireEvent.change(control('Photo'), { target: { value: 'no' } })
      fireEvent.change(control('Sort by'), {
        target: { value: 'created_at:desc' },
      })
      fireEvent.change(control('Per page'), { target: { value: '48' } })
      await tick()

      expect(urlParams()).toEqual({
        category: 'bags',
        status: 'returned',
        from: '2026-10-01',
        to: '2026-10-31',
        photo: 'no',
        sort: 'created_at',
        limit: '48',
      })
      expect(lastCall()).toEqual({
        category: 'bags',
        status: 'returned',
        found_from: '2026-10-01',
        found_to: '2026-10-31',
        has_image: false,
        sort: 'created_at',
        order: 'desc',
        limit: 48,
        offset: 0,
      })
    })

    it('debounces the location filter', async () => {
      renderItems()
      await tick()
      for (const value of ['g', 'gy', 'gym']) {
        fireEvent.change(control('Location'), { target: { value } })
        await tick(100)
      }
      expect(urlParams()).toEqual({})
      await tick(400)
      expect(urlParams()).toEqual({ location: 'gym' })
      expect(apiCalls().map((c) => c.location)).toEqual([undefined, 'gym'])
    })

    it('pages forward and back', async () => {
      itemsService.listItems.mockResolvedValue(pageOf(['Wallet'], 30))
      renderItems()
      await tick()
      fireEvent.click(screen.getByRole('button', { name: /next/i }))
      await tick()
      expect(urlParams()).toEqual({ page: '2' })
      expect(lastCall().offset).toBe(12)
      fireEvent.click(screen.getByRole('button', { name: /previous/i }))
      await tick()
      expect(urlParams()).toEqual({})
    })

    it('clears filters but keeps sort and page size', async () => {
      itemsService.listItems.mockResolvedValue(pageOf([]))
      renderItems(
        '/items?q=x&category=keys&photo=yes&sort=title&order=asc&limit=24',
      )
      await tick()
      fireEvent.click(
        screen.getByRole('button', { name: /clear filters \(3\)/i }),
      )
      await tick()
      expect(urlParams()).toEqual({ sort: 'title', order: 'asc', limit: '24' })
      expect(searchBox().value).toBe('')
    })

    it('moves a page past the end back to the last page', async () => {
      itemsService.listItems.mockResolvedValue(pageOf(['Wallet'], 20))
      renderItems('/items?page=9')
      await tick()
      await tick()
      expect(urlParams()).toEqual({ page: '2' })
    })
  })

  describe('browser navigation', () => {
    it('back and forward restore controls and results', async () => {
      itemsService.listItems.mockImplementation(async ({ category }) =>
        pageOf([category === 'keys' ? 'Car keys' : 'Wallet']),
      )
      renderItems()
      await tick()
      expect(titlesShown()).toEqual(['Wallet'])

      fireEvent.click(screen.getByRole('button', { name: /^keys$/i }))
      await tick()
      fireEvent.change(searchBox(), { target: { value: 'car' } })
      await tick(400)
      expect(urlParams()).toEqual({ category: 'keys', q: 'car' })
      expect(titlesShown()).toEqual(['Car keys'])
      const callsBefore = apiCalls().length

      await act(() => router.navigate(-1))
      expect(urlParams()).toEqual({ category: 'keys' })
      expect(searchBox().value).toBe('')

      await act(() => router.navigate(-1))
      expect(urlParams()).toEqual({})
      expect(titlesShown()).toEqual(['Wallet'])
      expect(
        screen.getByRole('button', { name: 'All categories', pressed: true }),
      ).toBeTruthy()

      await act(() => router.navigate(2))
      expect(urlParams()).toEqual({ category: 'keys', q: 'car' })
      expect(searchBox().value).toBe('car')
      expect(titlesShown()).toEqual(['Car keys'])

      // Every step was served from cache: no repeat requests.
      expect(apiCalls()).toHaveLength(callsBefore)
    })

    it('does not resend a pending search after navigating away from it', async () => {
      renderItems('/items?q=keys')
      await tick()
      fireEvent.change(searchBox(), { target: { value: 'keys and wallet' } })
      await act(() => router.navigate('/items?q=bag'))
      await tick(1000)
      expect(urlParams()).toEqual({ q: 'bag' })
      expect(apiCalls().map((c) => c.q)).toEqual(['keys', 'bag'])
    })
  })

  describe('rapid requests', () => {
    it('turns fast typing into a single request', async () => {
      renderItems()
      await tick()
      for (const value of ['w', 'wa', 'wal', 'wall', 'walle', 'wallet']) {
        fireEvent.change(searchBox(), { target: { value } })
        await tick(50)
      }
      await tick(400)
      expect(apiCalls().map((c) => c.q)).toEqual([undefined, 'wallet'])
    })

    it('shows the latest results when responses arrive out of order', async () => {
      const pending = []
      itemsService.listItems.mockImplementation(
        ({ sort, signal }) =>
          new Promise((resolve) => pending.push({ sort, signal, resolve })),
      )
      renderItems()
      await tick()
      pending[0].resolve(pageOf(['Initial']))
      await tick()

      fireEvent.change(control('Sort by'), { target: { value: 'title:asc' } })
      await tick()
      fireEvent.change(control('Sort by'), {
        target: { value: 'created_at:desc' },
      })
      await tick()
      const [, slow, fast] = pending
      expect([slow.sort, fast.sort]).toEqual(['title', 'created_at'])

      fast.resolve(pageOf(['Newest posted']))
      await tick()
      slow.resolve(pageOf(['Alphabetical']))
      await tick()

      expect(control('Sort by').value).toBe('created_at:desc')
      expect(titlesShown()).toEqual(['Newest posted'])
      // The superseded request was cancelled, not just ignored.
      expect(slow.signal.aborted).toBe(true)
    })

    it('does not refetch a search it already has', async () => {
      renderItems()
      await tick()
      fireEvent.click(screen.getByRole('button', { name: /^keys$/i }))
      await tick()
      fireEvent.click(screen.getByRole('button', { name: 'All categories' }))
      await tick()
      fireEvent.click(screen.getByRole('button', { name: /^keys$/i }))
      await tick()
      expect(apiCalls().map((c) => c.category)).toEqual([undefined, 'keys'])
    })

    it('ignores a search that only differs by whitespace', async () => {
      renderItems('/items?q=wallet')
      await tick()
      fireEvent.change(searchBox(), { target: { value: ' wallet  ' } })
      await tick(500)
      expect(apiCalls()).toHaveLength(1)
    })
  })

  it('submitting the search box searches immediately', async () => {
    renderItems()
    await tick()
    fireEvent.change(searchBox(), { target: { value: 'umbrella' } })
    fireEvent.submit(within(screen.getByRole('search')).getByRole('searchbox'))
    await tick()
    expect(urlParams()).toEqual({ q: 'umbrella' })
    await tick(1000)
    expect(apiCalls().map((c) => c.q)).toEqual([undefined, 'umbrella'])
  })
})
