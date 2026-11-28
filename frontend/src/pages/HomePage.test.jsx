import { useEffect } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as itemsService from '../services/items.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { HomePage } from './HomePage'

vi.mock('../services/items.service')

const current = { location: null }
function LocationProbe() {
  const location = useLocation()
  useEffect(() => {
    current.location = location
  }, [location])
  return null
}

function renderHome(url = '/') {
  const { Wrapper, store } = createWrapper()
  store.set(setSessionUserAtom, null)
  return render(
    <Wrapper>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <HomePage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}

const searchCalls = () =>
  itemsService.listItems.mock.calls.map(([params]) => params.q ?? '')

describe('HomePage search', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    itemsService.listItems.mockResolvedValue({
      items: [],
      total: 0,
      limit: 12,
      offset: 0,
    })
  })
  afterEach(() => vi.useRealTimers())

  it('debounces typing into one request and syncs the URL', async () => {
    renderHome()
    const input = screen.getByRole('searchbox', { name: /search found items/i })

    for (const value of ['w', 'wa', 'wal', 'wallet']) {
      fireEvent.change(input, { target: { value } })
      await act(() => vi.advanceTimersByTimeAsync(100))
    }
    expect(current.location.search).toBe('')

    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(new URLSearchParams(current.location.search).get('q')).toBe('wallet')
    expect(searchCalls()).toEqual(['', 'wallet'])
  })

  it('restores the search box from the URL', () => {
    renderHome('/?q=keys')
    expect(screen.getByRole('searchbox').value).toBe('keys')
    expect(searchCalls()).toEqual(['keys'])
  })

  it('submitting searches immediately', async () => {
    renderHome()
    const input = screen.getByRole('searchbox')
    fireEvent.change(input, { target: { value: 'umbrella' } })
    fireEvent.submit(input.closest('form'))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(new URLSearchParams(current.location.search).get('q')).toBe(
      'umbrella',
    )
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(searchCalls()).toEqual(['', 'umbrella'])
  })
})
