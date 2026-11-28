import { getErrorMessage } from '../../utils/errors'

/**
 * Turn a failed login/signup into where the form should show it:
 * a field (`email`, `password`) or the whole form (`root`).
 */
export function authErrorToForm(error, mode) {
  if (error?.status === 401) {
    return { field: 'root', message: 'Incorrect email or password.' }
  }
  if (error?.status === 409) {
    return {
      field: 'email',
      message: 'An account with this email already exists. Log in instead?',
    }
  }
  if (error?.status === 422) {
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
