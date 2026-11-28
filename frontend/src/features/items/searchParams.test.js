import { describe, expect, it } from 'vitest'

import {
  countActiveFilters,
  getDefaults,
  parseSearchParams,
  toApiParams,
  toSearchParams,
} from './searchParams'

const parse = (query, pageSize = 12) =>
  parseSearchParams(new URLSearchParams(query), pageSize)

describe('parseSearchParams', () => {
  it('uses defaults for an empty URL, with the preferred page size', () => {
    expect(parse('', 24)).toEqual({ ...getDefaults(24) })
  })

  it('reads every field', () => {
    expect(
      parse(
        'q=wallet&category=keys&status=all&location=gym&from=2026-01-01' +
          '&to=2026-02-01&photo=yes&sort=title&order=asc&page=3&limit=48',
      ),
    ).toEqual({
      q: 'wallet',
      category: 'keys',
      status: 'all',
      location: 'gym',
      from: '2026-01-01',
      to: '2026-02-01',
      photo: 'yes',
      sort: 'title',
      order: 'asc',
      page: 3,
      pageSize: 48,
    })
  })

  it('falls back to defaults for invalid values', () => {
    expect(
      parse(
        'category=spaceship&status=lost&photo=maybe&sort=price&order=up' +
          '&page=-2&limit=7&from=2026-02-30&to=yesterday',
      ),
    ).toEqual(getDefaults(12))
    expect(parse('page=2.5').page).toBe(1)
    expect(parse('page=abc').page).toBe(1)
  })

  it('trims text and swaps a reversed date range', () => {
    const f = parse(
      'q=%20%20keys%20&location=%20gym%20&from=2026-03-01&to=2026-01-01',
    )
    expect(f).toMatchObject({
      q: 'keys',
      location: 'gym',
      from: '2026-01-01',
      to: '2026-03-01',
    })
  })
})

describe('toSearchParams', () => {
  it('leaves defaults out of the URL', () => {
    expect(toSearchParams(getDefaults(12), 12).toString()).toBe('')
    expect(
      toSearchParams({ ...getDefaults(24), pageSize: 24 }, 24).toString(),
    ).toBe('')
  })

  it('round-trips through parse', () => {
    const query =
      'q=wallet&category=keys&status=returned&location=gym&from=2026-01-01' +
      '&to=2026-02-01&photo=no&sort=created_at&order=asc&page=2&limit=24'
    const filters = parse(query)
    expect(parse(toSearchParams(filters, 12).toString())).toEqual(filters)
  })

  it('writes the page size as `limit` only when it differs from the default', () => {
    const f = { ...getDefaults(12), pageSize: 48 }
    expect(toSearchParams(f, 12).get('limit')).toBe('48')
    expect(toSearchParams(f, 48).has('limit')).toBe(false)
  })
})

describe('toApiParams', () => {
  it('maps defaults to the API defaults', () => {
    expect(toApiParams(getDefaults(12))).toEqual({
      q: undefined,
      category: undefined,
      status: 'open',
      location: undefined,
      found_from: undefined,
      found_to: undefined,
      has_image: undefined,
      sort: 'found_on',
      order: 'desc',
      limit: 12,
      offset: 0,
    })
  })

  it('maps every filter and computes the offset', () => {
    expect(
      toApiParams(
        parse(
          'q=w&category=bags&status=all&location=gym&from=2026-01-01' +
            '&to=2026-01-31&photo=no&sort=title&order=asc&page=3&limit=24',
        ),
      ),
    ).toEqual({
      q: 'w',
      category: 'bags',
      status: undefined,
      location: 'gym',
      found_from: '2026-01-01',
      found_to: '2026-01-31',
      has_image: false,
      sort: 'title',
      order: 'asc',
      limit: 24,
      offset: 48,
    })
    expect(toApiParams(parse('photo=yes')).has_image).toBe(true)
  })
})

describe('countActiveFilters', () => {
  it('counts narrowing filters but not sort or paging', () => {
    expect(countActiveFilters(parse('sort=title&page=4&limit=48'), 12)).toBe(0)
    expect(
      countActiveFilters(parse('q=a&category=keys&status=all&photo=yes'), 12),
    ).toBe(4)
  })
})
