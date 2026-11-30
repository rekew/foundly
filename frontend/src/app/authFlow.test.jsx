import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StatusCodes } from 'http-status-codes'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { AuthSync } from '../features/auth/AuthSync'
import * as authService from '../services/auth.service'
import * as itemsService from '../services/items.service'
import * as profileService from '../services/profile.service'
import * as casesService from '../services/recoveryCases.service'
import { createWrapper } from '../test/utils'

vi.mock('../services/auth.service')
vi.mock('../services/items.service')
vi.mock('../services/profile.service')
vi.mock('../services/recoveryCases.service')
vi.mock('../services/claims.service')

// Capture AuthSync's "session expired" handler instead of making HTTP calls.
let onUnauthorizedHandler = null
vi.mock('../services/apiClient', () => ({
  apiClient: {},
  onUnauthorized: (handler) => {
    onUnauthorizedHandler = handler
    return () => {}
  },
}))

const ann = {
  id: 1,
  email: 'ann@example.com',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
}

const current = { location: null }
function LocationProbe() {
  const location = useLocation()
  useEffect(() => {
    current.location = location
  }, [location])
  return null
}
const path = () => `${current.location.pathname}${current.location.search}`

function renderApp(url) {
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

const unauthorized = () =>
  Object.assign(new Error('Not authenticated'), {
    status: StatusCodes.UNAUTHORIZED,
  })

describe('authentication flows', () => {
  beforeEach(() => {
    casesService.listRecoveryCases.mockResolvedValue([])
    itemsService.listItems.mockResolvedValue({
      items: [],
      total: 0,
      limit: 12,
      offset: 0,
    })
    profileService.getPreferences.mockResolvedValue({
      page_size: 12,
      card_density: 'comfortable',
      updated_at: null,
    })
    profileService.listSavedItems.mockResolvedValue([])
  })

  it('redirects guests from a protected page to login, then back after login', async () => {
    authService.getCurrentUser.mockRejectedValue(unauthorized())
    authService.login.mockResolvedValue(ann)
    renderApp('/reports')

    await screen.findByRole('heading', { name: 'Log in to Foundly' })
    expect(path()).toBe('/login?next=%2Freports')
    expect(casesService.listRecoveryCases).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ann@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

    await screen.findByRole('heading', { name: 'My lost items' })
    expect(path()).toBe('/reports')
    expect(authService.login).toHaveBeenCalledWith({
      email: 'ann@example.com',
      password: 'password-1',
    })
    // The signed-in user is shown in the header.
    expect(
      screen.getByRole('link', { name: 'Your profile' }).textContent,
    ).toMatch('ann@example.com')
  })

  it('keeps the session across a reload (no login needed)', async () => {
    authService.getCurrentUser.mockResolvedValue(ann)
    renderApp('/reports')
    await screen.findByRole('heading', { name: 'My lost items' })
    expect(path()).toBe('/reports')
    expect(authService.login).not.toHaveBeenCalled()
  })

  it('shows a loading state while the session is checked, without redirecting', async () => {
    let resolve
    authService.getCurrentUser.mockImplementation(
      () => new Promise((r) => (resolve = r)),
    )
    renderApp('/reports')
    expect(screen.getByRole('status').textContent).toMatch(/Loading/)
    expect(path()).toBe('/reports')
    expect(screen.queryByRole('link', { name: 'Log in' })).toBeNull()

    await act(async () => resolve(ann))
    await screen.findByRole('heading', { name: 'My lost items' })
  })

  it('shows an error with retry when the session check fails', async () => {
    authService.getCurrentUser
      .mockRejectedValueOnce(
        Object.assign(new Error('Cannot reach the server'), {
          code: 'NETWORK_ERROR',
        }),
      )
      .mockResolvedValue(ann)
    renderApp('/reports')

    expect(await screen.findByText(/Cannot reach the server/)).toBeTruthy()
    expect(path()).toBe('/reports') // not bounced to login
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('heading', { name: 'My lost items' })
  })

  it('does not show the login form to someone already signed in', async () => {
    authService.getCurrentUser.mockResolvedValue(ann)
    renderApp('/login?next=/reports')
    await screen.findByRole('heading', { name: 'My lost items' })
    expect(path()).toBe('/reports')
  })

  it('logs out from the header and locks protected pages again', async () => {
    authService.getCurrentUser.mockResolvedValue(ann)
    authService.logout.mockResolvedValue(undefined)
    renderApp('/reports')
    await screen.findByRole('heading', { name: 'My lost items' })

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(path()).toBe('/'))
    expect(authService.logout).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Log in' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Your profile' })).toBeNull()
  })

  it('signs out and asks to log in again when the session expires mid-use', async () => {
    authService.getCurrentUser.mockResolvedValue(ann)
    renderApp('/reports')
    await screen.findByRole('heading', { name: 'My lost items' })

    // Any API call returning 401 triggers this (see apiClient interceptor).
    act(() => onUnauthorizedHandler(unauthorized()))
    await screen.findByRole('heading', { name: 'Log in to Foundly' })
    expect(path()).toBe('/login?next=%2Freports')
  })

  it('signs up, logs in and lands on the requested page', async () => {
    authService.getCurrentUser.mockRejectedValue(unauthorized())
    authService.register.mockResolvedValue(ann)
    authService.login.mockResolvedValue(ann)
    renderApp('/register?next=/reports')

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'ann@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password-1' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'password-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    await screen.findByRole('heading', { name: 'My lost items' })
    expect(authService.register).toHaveBeenCalledWith({
      email: 'ann@example.com',
      password: 'password-1',
    })
    expect(authService.login).toHaveBeenCalled()
  })

  it('disables the submit button while logging in', async () => {
    authService.getCurrentUser.mockRejectedValue(unauthorized())
    authService.login.mockImplementation(() => new Promise(() => {}))
    renderApp('/login')
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'ann@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Log in/ }).disabled).toBe(
        true,
      ),
    )
  })
})
