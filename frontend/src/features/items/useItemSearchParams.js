import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { usePreferences } from '../preferences/usePreferences'
import {
  countActiveFilters,
  getDefaults,
  parseSearchParams,
  toApiParams,
  toSearchParams,
} from './searchParams'

/**
 * Browse-page search state, read from and written to the URL.
 *
 * - `filters`   validated values for the controls
 * - `apiParams` the matching `GET /items` query
 * - `setFilters(changes)` merges changes, goes back to page 1, and pushes a
 *   history entry (so back/forward steps through searches)
 * - `setPage(n)` changes page only
 * - `clearFilters()` drops every filter but keeps sort and page size
 *
 * The default page size comes from the user's saved preference.
 */
export function useItemSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { preferences } = usePreferences()
  const defaultPageSize = preferences.pageSize

  const filters = useMemo(
    () => parseSearchParams(searchParams, defaultPageSize),
    [searchParams, defaultPageSize],
  )
  const apiParams = useMemo(() => toApiParams(filters), [filters])

  const write = useCallback(
    (update, options) =>
      setSearchParams((prev) => {
        const current = parseSearchParams(prev, defaultPageSize)
        return toSearchParams(update(current), defaultPageSize)
      }, options),
    [setSearchParams, defaultPageSize],
  )

  const setFilters = useCallback(
    (changes, options) =>
      write((current) => ({ ...current, ...changes, page: 1 }), options),
    [write],
  )

  const setPage = useCallback(
    (page, options) => write((current) => ({ ...current, page }), options),
    [write],
  )

  const clearFilters = useCallback(
    () =>
      write((current) => ({
        ...getDefaults(defaultPageSize),
        sort: current.sort,
        order: current.order,
        pageSize: current.pageSize,
      })),
    [write, defaultPageSize],
  )

  return {
    filters,
    apiParams,
    setFilters,
    setPage,
    clearFilters,
    activeFilterCount: countActiveFilters(filters, defaultPageSize),
  }
}
