import { apiClient } from './apiClient'

/**
 * Recovery cases: a user's own reports of things they lost. Private to the
 * owner (other users get 404).
 *
 * @typedef {import('./items.service').Item} Item
 * @typedef {import('./items.service').ItemCategory} ItemCategory
 * @typedef {import('./claims.service').ClaimStatus} ClaimStatus
 *
 * @typedef {'searching'|'claimed'|'recovered'|'closed'} RecoveryCaseStatus
 *   Derived by the server from the case's claims:
 *   - searching: no active claim
 *   - claimed:   a claim filed from this case is waiting for the finder
 *   - recovered: a claim filed from this case was approved (final)
 *   - closed:    the owner stopped looking
 *
 * @typedef {Object} CaseClaim       A claim filed from a case.
 * @property {number} id
 * @property {ClaimStatus} status
 * @property {string} message
 * @property {string} created_at
 * @property {Item} item
 * @property {string|null} finder_email   Set once approved
 *
 * @typedef {Object} RecoveryCase
 * @property {number} id
 * @property {string} title
 * @property {string} description
 * @property {ItemCategory} category
 * @property {string} location       Where it was lost
 * @property {string} lost_on        YYYY-MM-DD
 * @property {RecoveryCaseStatus} status
 * @property {string|null} closed_at
 * @property {string} created_at
 * @property {string} updated_at
 * @property {CaseClaim|null} active_claim   The pending or approved claim
 * @property {CaseClaim[]} claims            All claims, newest first
 *
 * @typedef {Object} RecoveryCaseInput
 * @property {string} title
 * @property {string} description
 * @property {ItemCategory} category
 * @property {string} location
 * @property {string} lost_on
 *
 * @typedef {Object} CaseMatch
 * @property {Item} item
 * @property {number} score          0–100
 * @property {string[]} reasons      Why it matched, for display
 * @property {boolean} already_claimed
 */

const path = (id, suffix = '') =>
  `/recovery-cases/${encodeURIComponent(id)}${suffix}`

/** @returns {Promise<RecoveryCase[]>} */
export function listRecoveryCases({ signal } = {}) {
  return apiClient.get('/recovery-cases', { signal })
}

/** @returns {Promise<RecoveryCase>} */
export function getRecoveryCaseById(id, { signal } = {}) {
  return apiClient.get(path(id), { signal })
}

/**
 * @param {RecoveryCaseInput} payload
 * @returns {Promise<RecoveryCase>}
 */
export function createRecoveryCase(payload, { signal } = {}) {
  return apiClient.post('/recovery-cases', payload, { signal })
}

/**
 * @param {Partial<RecoveryCaseInput> & { closed?: boolean }} payload
 * @returns {Promise<RecoveryCase>}
 */
export function updateRecoveryCase(id, payload, { signal } = {}) {
  return apiClient.patch(path(id), payload, { signal })
}

export function deleteRecoveryCase(id, { signal } = {}) {
  return apiClient.delete(path(id), { signal })
}

/** Found items that may be this lost item, best first. @returns {Promise<CaseMatch[]>} */
export function listCaseMatches(id, { limit, signal } = {}) {
  return apiClient.get(path(id, '/matches'), {
    params: limit ? { limit } : undefined,
    signal,
  })
}

/**
 * Claim a found item on behalf of this case.
 * @param {{ item_id: number, message: string }} payload
 * @returns {Promise<import('./claims.service').Claim>}
 */
export function claimFromCase(id, payload, { signal } = {}) {
  return apiClient.post(path(id, '/claims'), payload, { signal })
}
