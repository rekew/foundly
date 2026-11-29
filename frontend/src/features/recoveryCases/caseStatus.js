/** Display info for each derived case status. */
export const CASE_STATUS = {
  searching: {
    label: 'Searching',
    tone: 'secondary',
    hint: 'Check the possible matches below and claim the one that is yours.',
  },
  claimed: {
    label: 'Claim sent',
    tone: 'warning',
    hint: 'The finder is reviewing your claim. We will show their contact here once they approve it.',
  },
  recovered: {
    label: 'Recovered',
    tone: 'success',
    hint: 'The finder approved your claim. Contact them to arrange the hand-over.',
  },
  closed: {
    label: 'Closed',
    tone: 'outline',
    hint: 'You closed this report. Reopen it to keep looking.',
  },
}

/** The journey shown as steps; `closed` sits outside it. */
export const CASE_STEPS = [
  { status: 'searching', label: 'Reported' },
  { status: 'claimed', label: 'Claimed a match' },
  { status: 'recovered', label: 'Recovered' },
]

/**
 * What the owner can do with a case right now. Mirrors the server's rules so
 * the UI only offers actions that will succeed.
 *
 * @param {import('../../services/recoveryCases.service').RecoveryCase} recoveryCase
 */
export function getCaseActions(recoveryCase) {
  const { status, active_claim: active } = recoveryCase
  return {
    canClaim: status === 'searching',
    canEdit: status !== 'recovered',
    canClose: status === 'searching',
    canReopen: status === 'closed',
    canWithdraw: status === 'claimed' && active?.status === 'pending',
    canDelete: true,
    showMatches: status === 'searching' || status === 'claimed',
  }
}

/** Index of the current step in CASE_STEPS (-1 when closed). */
export function getCaseStep(status) {
  return CASE_STEPS.findIndex((s) => s.status === status)
}

/** Bucket a 0–100 match score for display. */
export function matchStrength(score) {
  if (score >= 75) return { label: 'Strong match', tone: 'success' }
  if (score >= 55) return { label: 'Possible match', tone: 'warning' }
  return { label: 'Weak match', tone: 'outline' }
}
