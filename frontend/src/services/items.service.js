import { apiClient } from './apiClient'

/**
 * @typedef {'electronics'|'wallets'|'keys'|'bags'|'clothing'|'documents'|'jewelry'|'other'} ItemCategory
 * @typedef {'open'|'returned'} ItemStatus
 *
 * @typedef {Object} Item
 * @property {number} id
 * @property {string} title
 * @property {string} description
 * @property {ItemCategory} category
 * @property {string} location
 * @property {string} found_on      ISO date (YYYY-MM-DD)
 * @property {string|null} image_url
 * @property {ItemStatus} status
 * @property {number} finder_id
 * @property {string} created_at    ISO datetime
 *
 * @typedef {Object} ItemPage
 * @property {Item[]} items
 * @property {number} total
 * @property {number} limit
 * @property {number} offset
 */

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== ''),
  )
}

/**
 * @typedef {Object} ListItemsParams
 * @property {string} [q]              Search in title, description and location
 * @property {ItemCategory} [category]
 * @property {ItemStatus} [status]
 * @property {string} [location]       Case-insensitive "contains" match
 * @property {string} [found_from]     YYYY-MM-DD, inclusive
 * @property {string} [found_to]       YYYY-MM-DD, inclusive
 * @property {boolean} [has_image]
 * @property {'found_on'|'created_at'|'title'} [sort]   Default `found_on`
 * @property {'asc'|'desc'} [order]    Default `desc`
 * @property {number} [limit]          1–50, default 12
 * @property {number} [offset]
 */

/**
 * @param {ListItemsParams & { signal?: AbortSignal }} [params]
 * @returns {Promise<ItemPage>}
 */
export function listItems({ signal, ...params } = {}) {
  return apiClient.get('/items', { params: cleanParams(params), signal })
}

/** @returns {Promise<ItemPage>} */
/**
 * Items the signed-in user reported, optionally narrowed by category/status.
 * @param {{ category?: string, status?: 'open'|'returned', signal?: AbortSignal }} [params]
 */
export function listMyItems({ category, status, signal } = {}) {
  return apiClient.get('/items/mine', { params: { category, status }, signal })
}

/** @returns {Promise<Item>} */
export function getItemById(id, { signal } = {}) {
  return apiClient.get(`/items/${encodeURIComponent(id)}`, { signal })
}

/** @returns {Promise<Item>} */
export function createItem(payload, { signal } = {}) {
  return apiClient.post('/items', payload, { signal })
}

/** @returns {Promise<Item>} */
export function updateItem(id, payload, { signal } = {}) {
  return apiClient.patch(`/items/${encodeURIComponent(id)}`, payload, {
    signal,
  })
}

export function deleteItem(id, { signal } = {}) {
  return apiClient.delete(`/items/${encodeURIComponent(id)}`, { signal })
}
