import { PAGE_SIZES } from '../../store'
import { CATEGORY_VALUES } from './categories'

/**
 * The browse page's search state lives in the URL so it survives refresh,
 * can be shared, and follows back/forward. This module is the only place
 * that knows the URL format; everything else works with a `filters` object.
 *
 * URL key   filters field  values                          default
 * q         q              free text                       ''
 * category  category       CATEGORY_VALUES                 '' (all)
 * status    status         open | returned | all           open
 * location  location       free text                       ''
 * from      from           YYYY-MM-DD                      ''
 * to        to             YYYY-MM-DD                      ''
 * photo     photo          yes | no                        '' (any)
 * sort      sort           found_on | created_at | title   found_on
 * order     order          asc | desc                      desc
 * page      page           1, 2, …                         1
 * limit     pageSize       PAGE_SIZES                      user preference
 *
 * Unknown or invalid values fall back to the default, and defaults are left
 * out of the URL so equivalent searches share one URL (and one cache entry).
 */

export const STATUS_OPTIONS = ['open', 'returned', 'all']
export const PHOTO_OPTIONS = ['yes', 'no']
export const SORT_FIELDS = ['found_on', 'created_at', 'title']
export const SORT_ORDERS = ['asc', 'desc']

export const SORT_OPTIONS = [
  { sort: 'found_on', order: 'desc', label: 'Newest found' },
  { sort: 'found_on', order: 'asc', label: 'Oldest found' },
  { sort: 'created_at', order: 'desc', label: 'Recently posted' },
  { sort: 'title', order: 'asc', label: 'Title A–Z' },
  { sort: 'title', order: 'desc', label: 'Title Z–A' },
]

const BASE_DEFAULTS = {
  q: '',
  category: '',
  status: 'open',
  location: '',
  from: '',
  to: '',
  photo: '',
  sort: 'found_on',
  order: 'desc',
  page: 1,
}

/** Fields that narrow the results (used for "Clear filters" and counts). */
export const FILTER_FIELDS = [
  'q',
  'category',
  'status',
  'location',
  'from',
  'to',
  'photo',
]

const URL_KEYS = { pageSize: 'limit' }
const urlKey = (field) => URL_KEYS[field] ?? field

export function getDefaults(defaultPageSize = PAGE_SIZES[0]) {
  return { ...BASE_DEFAULTS, pageSize: defaultPageSize }
}

const oneOf = (allowed, value, fallback) =>
  allowed.includes(value) ? value : fallback

function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return ''
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
    ? value
    : ''
}

/** URLSearchParams → validated filters. */
export function parseSearchParams(params, defaultPageSize) {
  const d = getDefaults(defaultPageSize)
  const get = (field) => params.get(urlKey(field)) ?? ''

  let from = isoDate(get('from'))
  let to = isoDate(get('to'))
  if (from && to && from > to) [from, to] = [to, from]

  const page = Number(get('page'))
  const pageSize = Number(get('pageSize'))

  return {
    q: get('q').trim(),
    category: oneOf(CATEGORY_VALUES, get('category'), d.category),
    status: oneOf(STATUS_OPTIONS, get('status'), d.status),
    location: get('location').trim(),
    from,
    to,
    photo: oneOf(PHOTO_OPTIONS, get('photo'), d.photo),
    sort: oneOf(SORT_FIELDS, get('sort'), d.sort),
    order: oneOf(SORT_ORDERS, get('order'), d.order),
    page: Number.isInteger(page) && page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  }
}

/** Filters → URLSearchParams, leaving out anything at its default. */
export function toSearchParams(filters, defaultPageSize) {
  const d = getDefaults(defaultPageSize)
  const params = new URLSearchParams()
  for (const field of Object.keys(d)) {
    const value = filters[field]
    if (value === undefined || value === '' || value === d[field]) continue
    params.set(urlKey(field), String(value))
  }
  return params
}

/** Filters → query params for `GET /items`. */
export function toApiParams(filters) {
  return {
    q: filters.q || undefined,
    category: filters.category || undefined,
    status: filters.status === 'all' ? undefined : filters.status,
    location: filters.location || undefined,
    found_from: filters.from || undefined,
    found_to: filters.to || undefined,
    has_image:
      filters.photo === 'yes'
        ? true
        : filters.photo === 'no'
          ? false
          : undefined,
    sort: filters.sort,
    order: filters.order,
    limit: filters.pageSize,
    offset: (filters.page - 1) * filters.pageSize,
  }
}

/** How many filters differ from their defaults. */
export function countActiveFilters(filters, defaultPageSize) {
  const d = getDefaults(defaultPageSize)
  return FILTER_FIELDS.filter((f) => filters[f] !== d[f]).length
}
