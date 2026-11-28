import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

// Saved preferences live in localStorage; don't let one test's leak into the next.
beforeEach(() => localStorage.clear())
afterEach(() => cleanup())
