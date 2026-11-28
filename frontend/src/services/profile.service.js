import { apiClient } from './apiClient'

/**
 * The signed-in user's own data. Every endpoint is under `/me`, so the server
 * always uses the session's user; there is no user id to pass.
 *
 * @typedef {import('./items.service').Item} Item
 *
 * @typedef {Object} ServerPreferences
 * @property {12|24|48} page_size
 * @property {'comfortable'|'compact'} card_density
 * @property {string|null} updated_at   null until first saved
 *
 * @typedef {Object} SavedItem
 * @property {Item} item
 * @property {string} note            Private note, up to 500 characters
 * @property {string} created_at
 * @property {string} updated_at
 *
 * @typedef {Object} ProfileStats
 * @property {number} items_found
 * @property {number} items_returned
 * @property {number} claims_sent
 * @property {number} claims_pending
 * @property {number} claims_approved
 * @property {number} reports_searching
 * @property {number} reports_claimed
 * @property {number} reports_recovered
 * @property {number} reports_closed
 * @property {number} saved_items
 *
 * @typedef {Object} Profile
 * @property {number} id
 * @property {string} email
 * @property {string} member_since
 * @property {ProfileStats} stats
 */

/** @returns {Promise<Profile>} */
export function getProfile({ signal } = {}) {
  return apiClient.get('/me/profile', { signal })
}

/** @returns {Promise<ServerPreferences>} */
export function getPreferences({ signal } = {}) {
  return apiClient.get('/me/preferences', { signal })
}

/**
 * @param {Partial<Pick<ServerPreferences, 'page_size'|'card_density'>>} patch
 * @returns {Promise<ServerPreferences>}
 */
export function updatePreferences(patch, { signal } = {}) {
  return apiClient.patch('/me/preferences', patch, { signal })
}

/** Newest first. @returns {Promise<SavedItem[]>} */
export function listSavedItems({ signal } = {}) {
  return apiClient.get('/me/saved-items', { signal })
}

/** Save an item, or update its note if already saved. @returns {Promise<SavedItem>} */
export function saveItem(itemId, { note = '' } = {}, { signal } = {}) {
  return apiClient.put(
    `/me/saved-items/${encodeURIComponent(itemId)}`,
    { note },
    { signal },
  )
}

export function unsaveItem(itemId, { signal } = {}) {
  return apiClient.delete(`/me/saved-items/${encodeURIComponent(itemId)}`, {
    signal,
  })
}
