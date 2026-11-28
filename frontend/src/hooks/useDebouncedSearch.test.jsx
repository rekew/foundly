import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDebouncedSearch } from './useDebouncedSearch'

/** Simulates the URL: onSearch writes the committed term back as `value`. */
function setup(initial = '', delay = 300) {
  const onSearch = vi.fn()
  const hook = renderHook(
    ({ value }) =>
      useDebouncedSearch(
        value,
        (term) => {
          onSearch(term)
          hook.rerender({ value: term })
        },
        { delay },
      ),
    { initialProps: { value: initial } },
  )
  return { ...hook, onSearch }
}

describe('useDebouncedSearch', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('commits once, after typing pauses', () => {
    const { result, onSearch } = setup()
    act(() => result.current.setDraft('w'))
    act(() => vi.advanceTimersByTime(100))
    act(() => result.current.setDraft('wa'))
    act(() => vi.advanceTimersByTime(100))
    act(() => result.current.setDraft('wallet'))
    expect(result.current.draft).toBe('wallet')
    expect(result.current.isPending).toBe(true)
    expect(onSearch).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(300))
    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('wallet')
    expect(result.current.isPending).toBe(false)
  })

  it('trims and skips commits that would not change the term', () => {
    const { result, onSearch } = setup('wallet')
    act(() => result.current.setDraft('  wallet '))
    act(() => vi.advanceTimersByTime(300))
    expect(onSearch).not.toHaveBeenCalled()

    act(() => result.current.setDraft(' keys '))
    act(() => vi.advanceTimersByTime(300))
    expect(onSearch).toHaveBeenCalledWith('keys')
  })

  it('keeps what the user is typing after its own commit', () => {
    const { result } = setup()
    act(() => result.current.setDraft('blue '))
    act(() => vi.advanceTimersByTime(300))
    // value is now "blue" but the trailing space must survive
    expect(result.current.draft).toBe('blue ')
  })

  it('flush commits immediately and cancels the pending timer', () => {
    const { result, onSearch } = setup()
    act(() => result.current.setDraft('keys'))
    act(() => result.current.flush())
    expect(onSearch).toHaveBeenCalledWith('keys')
    act(() => vi.advanceTimersByTime(1000))
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it('follows outside changes and drops the pending commit', () => {
    const { result, rerender, onSearch } = setup('wallet')
    act(() => result.current.setDraft('walle'))
    rerender({ value: '' }) // e.g. "Clear filters" or browser back
    expect(result.current.draft).toBe('')
    act(() => vi.advanceTimersByTime(1000))
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('does not commit after unmount', () => {
    const { result, unmount, onSearch } = setup()
    act(() => result.current.setDraft('keys'))
    unmount()
    vi.advanceTimersByTime(1000)
    expect(onSearch).not.toHaveBeenCalled()
  })
})
