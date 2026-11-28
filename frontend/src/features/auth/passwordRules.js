/**
 * Signup password rules. Mirrors backend/app/core/passwords.py, which is the
 * check that actually counts; these give instant feedback while typing.
 */
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

export const PASSWORD_RULES = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN} characters`,
    test: (pw) => pw.length >= PASSWORD_MIN,
  },
  { id: 'number', label: 'One number', test: (pw) => /\d/.test(pw) },
  {
    id: 'special',
    label: 'One special character (e.g. ! - # @)',
    test: (pw) => /[^A-Za-z0-9\s]/.test(pw),
  },
]

/** Each rule with whether `password` meets it. */
export function checkPassword(password = '') {
  return PASSWORD_RULES.map((rule) => ({ ...rule, met: rule.test(password) }))
}
