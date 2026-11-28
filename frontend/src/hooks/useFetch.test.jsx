import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createWrapper } from '../test/utils'
import { useFetch } from './useFetch'

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useFetch', () => {
  it('goes loading → success with the data', async () => {
    const { Wrapper } = createWrapper()
    const request = deferred()
    const { result } = renderHook(
      () => useFetch({ queryKey: ['a'], queryFn: () => request.promise }),
      { wrapper: Wrapper },
    )
    expect(result.current.status).toBe('loading')
    expect(result.current.isLoading).toBe(true)

    await act(async () => request.resolve([{ id: 1 }]))
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.data).toEqual([{ id: 1 }])
    expect(result.current.isSuccess).toBe(true)
  })

  it('reports empty lists and empty pages', async () => {
    const { Wrapper } = createWrapper()
    const list = renderHook(
      () => useFetch({ queryKey: ['list'], queryFn: async () => [] }),
      { wrapper: Wrapper },
    )
    const page = renderHook(
      () =>
        useFetch({
          queryKey: ['page'],
          queryFn: async () => ({ items: [], total: 0 }),
        }),
      { wrapper: Wrapper },
    )
    await waitFor(() => expect(list.result.current.status).toBe('empty'))
    await waitFor(() => expect(page.result.current.status).toBe('empty'))
    expect(page.result.current.isSuccess).toBe(true)
  })

  it('accepts a custom isEmpty', async () => {
    const { Wrapper } = createWrapper()
    const { result } = renderHook(
      () =>
        useFetch({
          queryKey: ['custom'],
          queryFn: async () => ({ count: 0 }),
          isEmpty: (d) => d.count === 0,
        }),
      { wrapper: Wrapper },
    )
    await waitFor(() => expect(result.current.status).toBe('empty'))
  })

  it('reports errors and recovers on retry', async () => {
    const { Wrapper } = createWrapper()
    const queryFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(['ok'])
    const { result } = renderHook(
      () => useFetch({ queryKey: ['flaky'], queryFn }),
      { wrapper: Wrapper },
    )
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.error.message).toBe('boom')

    await act(() => result.current.retry())
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.data).toEqual(['ok'])
  })

  it('is idle while disabled and does not fetch', () => {
    const { Wrapper } = createWrapper()
    const queryFn = vi.fn()
    const { result } = renderHook(
      () => useFetch({ queryKey: ['off'], queryFn, enabled: false }),
      { wrapper: Wrapper },
    )
    expect(result.current.status).toBe('idle')
    expect(queryFn).not.toHaveBeenCalled()
  })

  it('shares one request between components using the same key', async () => {
    const { Wrapper } = createWrapper()
    const queryFn = vi.fn(async () => ['x'])
    const use = () => useFetch({ queryKey: ['shared'], queryFn })
    const a = renderHook(use, { wrapper: Wrapper })
    const b = renderHook(use, { wrapper: Wrapper })
    await waitFor(() => expect(a.result.current.isSuccess).toBe(true))
    await waitFor(() => expect(b.result.current.isSuccess).toBe(true))
    expect(queryFn).toHaveBeenCalledTimes(1)
  })

  it('ignores a slow earlier response when the key changes', async () => {
    const { Wrapper } = createWrapper()
    const slow = deferred()
    const fast = deferred()
    const { result, rerender } = renderHook(
      ({ q }) =>
        useFetch({
          queryKey: ['search', q],
          queryFn: () => (q === 'a' ? slow.promise : fast.promise),
        }),
      { wrapper: Wrapper, initialProps: { q: 'a' } },
    )
    rerender({ q: 'ab' })
    await act(async () => fast.resolve(['ab']))
    await waitFor(() => expect(result.current.data).toEqual(['ab']))
    await act(async () => slow.resolve(['a']))
    await new Promise((r) => setTimeout(r, 20))
    expect(result.current.data).toEqual(['ab'])
  })
})
