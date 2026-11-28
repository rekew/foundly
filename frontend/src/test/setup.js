import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

// The full suite runs files in parallel; give async UI (lazy pages,
// queries) more than the 1s default before failing.
configure({ asyncUtilTimeout: 3000 })

// Saved preferences live in localStorage; don't let one test's leak into the next.
beforeEach(() => localStorage.clear())
afterEach(() => cleanup())
