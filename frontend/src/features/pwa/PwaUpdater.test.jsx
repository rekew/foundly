import { render } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import { PwaUpdater } from './PwaUpdater'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn() }),
}))

const sw = vi.hoisted(() => ({
  offlineReady: false,
  needRefresh: false,
  update: null,
}))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: [sw.offlineReady, vi.fn()],
    needRefresh: [sw.needRefresh, vi.fn()],
    updateServiceWorker: sw.update,
  }),
}))

describe('PwaUpdater', () => {
  it('says when the app is ready to work offline', () => {
    sw.offlineReady = true
    sw.needRefresh = false
    render(<PwaUpdater />)
    expect(toast.success).toHaveBeenCalledWith(
      'Foundly is ready to work offline',
    )
  })

  it('offers a reload when a new version is waiting', () => {
    sw.offlineReady = false
    sw.needRefresh = true
    sw.update = vi.fn()
    render(<PwaUpdater />)
    const [message, options] = toast.mock.calls[0]
    expect(message).toBe('A new version of Foundly is available')
    expect(options.action.label).toBe('Reload')
    options.action.onClick()
    expect(sw.update).toHaveBeenCalledWith(true)
  })
})
