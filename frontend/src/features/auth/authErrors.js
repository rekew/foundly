import { StatusCodes } from 'http-status-codes'

import { getErrorMessage } from '../../utils/errors'

/**
 * Turn a failed login/signup into where the form should show it:
 * a field (`email`, `password`) or the whole form (`root`).
 */
export function authErrorToForm(error, mode) {
  if (error?.status === StatusCodes.UNAUTHORIZED) {
    return { field: 'root', message: 'Incorrect email or password.' }
  }
  if (error?.status === StatusCodes.CONFLICT) {
    return {
      field: 'email',
      message: 'An account with this email already exists. Log in instead?',
    }
  }
  if (error?.status === StatusCodes.UNPROCESSABLE_ENTITY) {
    const first = error.details?.detail?.[0]
    const field = first?.loc?.at(-1)
    if (field === 'email' || field === 'password') {
      return { field, message: getErrorMessage(error).replace(/^\w+: /, '') }
    }
  }
  return {
    field: 'root',
    message: getErrorMessage(
      error,
      mode === 'register'
        ? 'Could not create your account.'
        : 'Could not log in.',
    ),
  }
}
