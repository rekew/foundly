import { describe, expect, it } from 'vitest'

import { checkPassword } from './passwordRules'

const met = (pw) =>
  Object.fromEntries(checkPassword(pw).map((r) => [r.id, r.met]))

describe('password rules', () => {
  it.each([
    ['', { length: false, number: false, special: false }],
    ['password', { length: true, number: false, special: false }],
    ['password1', { length: true, number: true, special: false }],
    ['pass-1', { length: false, number: true, special: true }],
    ['password-1', { length: true, number: true, special: true }],
    ['correct horse 9!', { length: true, number: true, special: true }],
    ['spaces only 1   ', { length: true, number: true, special: false }],
    ['ÄÖÜäöü1€', { length: true, number: true, special: true }],
  ])('%j', (pw, expected) => {
    expect(met(pw)).toEqual(expected)
  })
})
