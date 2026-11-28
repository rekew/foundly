import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { RouteErrorBoundary } from './RouteErrorBoundary'

function Boom({ message }) {
  throw new Error(message)
}

describe('RouteErrorBoundary', () => {
  it('explains a page that failed to download and offers a retry', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <RouteErrorBoundary resetKey="/about">
        <Boom message="Failed to fetch dynamically imported module: /assets/AboutPage.js" />
      </RouteErrorBoundary>,
    )
    expect(screen.getByText(/could not be loaded/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('clears the error when the user navigates elsewhere', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/broken">
        <Boom message="render failed" />
      </RouteErrorBoundary>,
    )
    expect(screen.getByText(/Something went wrong/)).toBeTruthy()
    rerender(
      <RouteErrorBoundary resetKey="/about">
        <p>About page</p>
      </RouteErrorBoundary>,
    )
    expect(screen.getByText('About page')).toBeTruthy()
  })
})
