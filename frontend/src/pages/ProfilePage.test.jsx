import { MemoryRouter } from 'react-router'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PreferencesSync } from '../features/preferences/PreferencesSync'
import { SaveItemButton } from '../features/profile/SaveItemButton'
import * as profileService from '../services/profile.service'
import { setSessionUserAtom } from '../store'
import { createWrapper } from '../test/utils'
import { ProfilePage } from './ProfilePage'

vi.mock('../services/profile.service')

const ann = { id: 1, email: 'ann@example.com' }
const bob = { id: 2, email: 'bob@example.com' }

const item = (id, title) => ({
  id,
  title,
  description: 'Something someone found.',
  category: 'wallets',
  location: 'Main library',
  found_on: '2026-11-20',
  image_url: null,
  status: 'open',
  finder_id: 9,
  created_at: '2026-11-20T10:00:00Z',
})
const saved = (it, note = '') => ({
  item: it,
  note,
  created_at: '2026-11-21T10:00:00Z',
  updated_at: '2026-11-21T10:00:00Z',
})
const STATS = {
  items_found: 3,
  items_returned: 1,
  claims_sent: 2,
  claims_pending: 1,
  claims_approved: 1,
  reports_searching: 1,
  reports_claimed: 1,
  reports_recovered: 2,
  reports_closed: 0,
  saved_items: 2,
}

function renderWith(ui, user = ann) {
  const wrapper = createWrapper()
  wrapper.store.set(setSessionUserAtom, user)
  const result = render(
    <wrapper.Wrapper>
      <MemoryRouter>
        <PreferencesSync />
        {ui}
      </MemoryRouter>
    </wrapper.Wrapper>,
  )
  return { ...result, store: wrapper.store }
}

describe('ProfilePage', () => {
  beforeEach(() => {
    profileService.getProfile.mockResolvedValue({
      id: 1,
      email: 'ann@example.com',
      member_since: '2026-01-15T09:00:00Z',
      stats: STATS,
    })
    profileService.getPreferences.mockResolvedValue({
      page_size: 24,
      card_density: 'compact',
      updated_at: 'x',
    })
    profileService.updatePreferences.mockImplementation(async (patch) => ({
      page_size: 24,
      card_density: 'compact',
      ...patch,
      updated_at: 'y',
    }))
    profileService.listSavedItems.mockResolvedValue([
      saved(item(10, 'Black wallet'), 'Check the zip'),
      saved(item(11, 'Blue umbrella')),
    ])
  })

  it('shows account info and calculated stats', async () => {
    renderWith(<ProfilePage />)
    expect(
      await screen.findByRole('heading', { name: 'ann@example.com' }),
    ).toBeTruthy()
    expect(screen.getByText(/Member since/)).toBeTruthy()
    expect(screen.getByLabelText('Items found: 3')).toBeTruthy()
    expect(screen.getByText('1 returned to owners')).toBeTruthy()
    expect(screen.getByLabelText('Lost reports: 4')).toBeTruthy()
    expect(screen.getByText('2 recovered · 2 active')).toBeTruthy()
    expect(screen.getByLabelText('Saved items: 2')).toBeTruthy()
  })

  it('shows and changes server preferences', async () => {
    renderWith(<ProfilePage />)
    const select = await screen.findByLabelText('Items per page')
    await waitFor(() => expect(select.value).toBe('24'))
    expect(
      screen.getByRole('button', { name: /compact/i, pressed: true }),
    ).toBeTruthy()

    fireEvent.change(select, { target: { value: '48' } })
    await waitFor(() =>
      expect(profileService.updatePreferences).toHaveBeenCalledWith({
        page_size: 48,
      }),
    )
    expect(select.value).toBe('48')

    fireEvent.click(screen.getByRole('button', { name: /detailed/i }))
    await waitFor(() =>
      expect(profileService.updatePreferences).toHaveBeenLastCalledWith({
        card_density: 'comfortable',
      }),
    )
  })

  it('lists saved items with notes, edits a note and removes an item', async () => {
    profileService.saveItem.mockImplementation(async (id, { note }) =>
      saved(item(id, 'Blue umbrella'), note),
    )
    profileService.unsaveItem.mockResolvedValue(undefined)
    renderWith(<ProfilePage />)

    expect(await screen.findByText('Check the zip')).toBeTruthy()
    expect(screen.getByText('No note')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: 'Edit note for Blue umbrella' }),
    )
    fireEvent.change(screen.getByLabelText('Note for Blue umbrella'), {
      target: { value: '  Ask the gym desk  ' },
    })
    // What the server returns once the note is stored.
    profileService.listSavedItems.mockResolvedValue([
      saved(item(10, 'Black wallet'), 'Check the zip'),
      saved(item(11, 'Blue umbrella'), 'Ask the gym desk'),
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    await waitFor(() =>
      expect(profileService.saveItem).toHaveBeenCalledWith(11, {
        note: 'Ask the gym desk',
      }),
    )
    expect(await screen.findByText('Ask the gym desk')).toBeTruthy()

    profileService.listSavedItems.mockResolvedValue([
      saved(item(11, 'Blue umbrella'), 'Ask the gym desk'),
    ])
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove Black wallet from saved items',
      }),
    )
    await waitFor(() =>
      expect(profileService.unsaveItem.mock.calls[0][0]).toBe(10),
    )
    await waitFor(() => expect(screen.queryByText('Black wallet')).toBeNull())
  })

  it('blocks notes over 500 characters before sending', async () => {
    renderWith(<ProfilePage />)
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Edit note for Blue umbrella',
      }),
    )
    fireEvent.change(screen.getByLabelText('Note for Blue umbrella'), {
      target: { value: 'x'.repeat(501) },
    })
    expect(screen.getByText('501/500')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save note' }).disabled).toBe(
      true,
    )
  })

  it('shows an empty state with no saved items', async () => {
    profileService.listSavedItems.mockResolvedValue([])
    renderWith(<ProfilePage />)
    expect(await screen.findByText('Nothing saved yet')).toBeTruthy()
  })

  it("never shows one account's saved items to the next", async () => {
    let releaseBob
    profileService.listSavedItems
      .mockResolvedValueOnce([saved(item(10, 'Ann wallet'), 'Ann note')])
      .mockImplementationOnce(
        () => new Promise((resolve) => (releaseBob = resolve)),
      )
    const { store } = renderWith(<ProfilePage />)
    expect(await screen.findByText('Ann note')).toBeTruthy()

    act(() => store.set(setSessionUserAtom, bob))
    // While Bob's list loads, Ann's must not be on screen.
    await waitFor(() => expect(screen.queryByText('Ann note')).toBeNull())
    await act(async () => releaseBob([saved(item(12, 'Bob keys'), 'Bob note')]))
    expect(await screen.findByText('Bob note')).toBeTruthy()
    expect(screen.queryByText('Ann wallet')).toBeNull()
  })
})

describe('SaveItemButton', () => {
  const target = item(20, 'Red scarf')

  it('asks guests to log in', () => {
    renderWith(<SaveItemButton item={target} />, null)
    const link = screen.getByRole('link', { name: 'Log in to save this item' })
    expect(link.getAttribute('href')).toMatch(/^\/login\?next=/)
    expect(profileService.listSavedItems).not.toHaveBeenCalled()
  })

  it('saves and unsaves, updating straight away', async () => {
    let finishSave
    profileService.listSavedItems.mockResolvedValue([])
    profileService.saveItem.mockImplementation(
      () => new Promise((resolve) => (finishSave = resolve)),
    )
    profileService.unsaveItem.mockResolvedValue(undefined)
    renderWith(<SaveItemButton item={target} />)

    const button = await screen.findByRole('button', { name: 'Save item' })
    await waitFor(() =>
      expect(profileService.listSavedItems).toHaveBeenCalled(),
    )
    fireEvent.click(button)
    // Shown as saved while the request is still in flight.
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('true'),
    )
    expect(profileService.saveItem).toHaveBeenCalledWith(20, { note: '' })
    profileService.listSavedItems.mockResolvedValue([saved(target)])
    await act(async () => finishSave(saved(target)))
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('true'),
    )

    profileService.listSavedItems.mockResolvedValue([])
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove from saved items' }),
    )
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('false'),
    )
    expect(profileService.unsaveItem.mock.calls[0][0]).toBe(20)
  })

  it('rolls back when saving fails', async () => {
    let failSave
    profileService.listSavedItems.mockResolvedValue([])
    profileService.saveItem.mockImplementation(
      () => new Promise((_, reject) => (failSave = reject)),
    )
    renderWith(<SaveItemButton item={target} />)
    const button = await screen.findByRole('button', { name: 'Save item' })
    await waitFor(() =>
      expect(profileService.listSavedItems).toHaveBeenCalled(),
    )
    fireEvent.click(button)
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('true'),
    )
    await act(async () => failSave(new Error('offline')))
    await waitFor(() =>
      expect(button.getAttribute('aria-pressed')).toBe('false'),
    )
  })
})
