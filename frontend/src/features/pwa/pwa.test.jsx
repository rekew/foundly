import { MemoryRouter } from 'react-router'

import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ErrorState } from '../../components/common/ErrorState'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { OfflinePage } from '../../pages/OfflinePage'
import { ConnectionStatus } from './ConnectionStatus'
import { InstallButton } from './InstallButton'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn() }),
}))

function setOnline(online) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    get: () => online,
  })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

const networkError = { code: 'NETWORK_ERROR', message: 'Network Error' }
const inRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('online/offline status', () => {
  afterEach(() => setOnline(true))

  it('useOnlineStatus follows the browser', () => {
    const { result } = renderHook(() => useOnlineStatus())
    expect(result.current).toBe(true)
    act(() => setOnline(false))
    expect(result.current).toBe(false)
    act(() => setOnline(true))
    expect(result.current).toBe(true)
  })

  it('shows a banner while offline and a toast when back online', () => {
    render(<ConnectionStatus />)
    expect(screen.queryByText(/You're offline/)).toBeNull()

    act(() => setOnline(false))
    expect(screen.getByRole('status').textContent).toMatch(/You're offline\./)
    expect(toast.success).not.toHaveBeenCalled()

    act(() => setOnline(true))
    expect(screen.queryByText(/You're offline/)).toBeNull()
    expect(toast.success).toHaveBeenCalledWith('Back online')
  })

  it('does not announce "back online" on a normal first load', () => {
    render(<ConnectionStatus />)
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('offline page', () => {
  afterEach(() => setOnline(true))

  it('the /offline page explains what still works', () => {
    inRouter(<OfflinePage />)
    expect(screen.getByRole('heading', { name: "You're offline" })).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Browse saved items' })
        .getAttribute('href'),
    ).toBe('/items')
  })

  it('pages whose data fails while offline show the offline page', () => {
    setOnline(false)
    const retry = vi.fn()
    inRouter(<ErrorState error={networkError} onRetry={retry} />)
    expect(screen.getByRole('heading', { name: "You're offline" })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalled()
  })

  it('a network error while online is a normal error, not "offline"', () => {
    inRouter(<ErrorState error={networkError} />)
    expect(screen.queryByText("You're offline")).toBeNull()
    expect(screen.getByText(/Cannot reach the server/)).toBeTruthy()
  })
})

describe('install button', () => {
  let matchMedia
  beforeEach(() => {
    matchMedia = window.matchMedia
    window.matchMedia = vi.fn(() => ({ matches: false }))
  })
  afterEach(() => {
    window.matchMedia = matchMedia
  })

  function promptEvent(outcome) {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = vi.fn()
    event.userChoice = Promise.resolve({ outcome })
    return event
  }

  it('stays hidden until the browser offers installation', () => {
    render(<InstallButton />)
    expect(screen.queryByRole('button', { name: /Install app/ })).toBeNull()
  })

  it("shows the browser's install prompt and hides after installing", async () => {
    render(<InstallButton />)
    const event = promptEvent('accepted')
    act(() => window.dispatchEvent(event))
    expect(event.defaultPrevented).toBe(true) // we show our own button instead

    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Install app/ })),
    )
    expect(event.prompt).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Install app/ })).toBeNull()
  })

  it('hides once the app is installed', () => {
    render(<InstallButton />)
    act(() => window.dispatchEvent(promptEvent('dismissed')))
    expect(screen.getByRole('button', { name: /Install app/ })).toBeTruthy()
    act(() => window.dispatchEvent(new Event('appinstalled')))
    expect(screen.queryByRole('button', { name: /Install app/ })).toBeNull()
  })

  it('is never shown inside the installed app', () => {
    window.matchMedia = vi.fn(() => ({ matches: true }))
    render(<InstallButton />)
    act(() => window.dispatchEvent(promptEvent('accepted')))
    expect(screen.queryByRole('button', { name: /Install app/ })).toBeNull()
  })
})
