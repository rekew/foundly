import { MemoryRouter } from 'react-router'

import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import * as itemsService from '../services/items.service'
import { createWrapper } from '../test/utils'
import { AboutPage } from './AboutPage'

vi.mock('../services/items.service')

describe('AboutPage', () => {
  it('explains the workflow and shows live totals from the API', async () => {
    itemsService.listItems.mockImplementation(async ({ status }) => ({
      items: [],
      total: status === 'open' ? 87 : 33,
      limit: 1,
      offset: 0,
    }))
    const { Wrapper } = createWrapper()
    render(
      <Wrapper>
        <MemoryRouter>
          <AboutPage />
        </MemoryRouter>
      </Wrapper>,
    )
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    await waitFor(() => expect(screen.getByText('87')).toBeTruthy())
    expect(screen.getByText('33')).toBeTruthy()
    // Only totals are needed, so each count asks for a single row.
    expect(
      itemsService.listItems.mock.calls.map(([p]) => [p.status, p.limit]),
    ).toEqual(
      expect.arrayContaining([
        ['open', 1],
        ['returned', 1],
      ]),
    )
  })
})
