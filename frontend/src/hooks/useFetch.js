import { useQuery } from '@tanstack/react-query'

function defaultIsEmpty(data) {
  if (data == null) return true
  if (Array.isArray(data)) return data.length === 0
  if (Array.isArray(data.items)) return data.items.length === 0
  return false
}

/**
 * Fetch data through TanStack Query and describe it with one `status`, so
 * pages can render loading / error / empty / success without re-deriving it.
 *
 * Caching, deduplication, request cancellation (`signal`) and ignoring
 * out-of-order responses all come from TanStack Query; this hook only shapes
 * the result.
 *
 * @template T
 * @param {import('@tanstack/react-query').UseQueryOptions<T> & {
 *   isEmpty?: (data: T) => boolean
 * }} options
 */
export function useFetch({ isEmpty = defaultIsEmpty, ...options }) {
  const query = useQuery(options)

  let status
  if (query.isPending) {
    status = query.fetchStatus === 'idle' ? 'idle' : 'loading'
  } else if (query.isError) {
    status = 'error'
  } else {
    status = isEmpty(query.data) ? 'empty' : 'success'
  }

  return {
    status,
    data: query.data,
    error: query.error,
    isIdle: status === 'idle',
    isLoading: status === 'loading',
    isError: status === 'error',
    isEmpty: status === 'empty',
    isSuccess: status === 'success' || status === 'empty',
    /** A background refetch is running while older data is shown. */
    isRefreshing: query.isFetching && !query.isPending,
    /** Showing the previous page's data while the next one loads. */
    isPlaceholderData: query.isPlaceholderData,
    retry: query.refetch,
  }
}
