import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StatusCodes } from 'http-status-codes'
import { describe, expect, it, vi } from 'vitest'

import { AuthForm } from './AuthForm'

const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = (name) => fireEvent.click(screen.getByRole('button', { name }))
const rule = (text) =>
  within(screen.getByRole('list', { name: 'Password requirements' }))
    .getByText(text)
    .closest('li')

describe('signup form', () => {
  const setup = (onSubmit = vi.fn().mockResolvedValue()) => {
    render(<AuthForm mode="register" onSubmit={onSubmit} />)
    return onSubmit
  }

  it('validates email, password rules and confirmation before sending', async () => {
    const onSubmit = setup()
    submit('Create account')
    expect(await screen.findByText('Enter your email')).toBeTruthy()
    expect(
      screen.getByText(
        /Password needs: at least 8 characters, one number, one special character/,
      ),
    ).toBeTruthy()
    expect(screen.getByText('Confirm your password')).toBeTruthy()

    type('Email', 'not-an-email')
    type('Password', 'password1')
    type('Confirm password', 'password2')
    submit('Create account')
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy()
    expect(
      screen.getByText('Password needs: one special character'),
    ).toBeTruthy()
    expect(screen.getByText('Passwords do not match')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows each rule being met while typing', () => {
    setup()
    const state = () =>
      ['At least 8 characters', 'One number', /One special character/].map(
        (t) => rule(t).textContent.includes('(met)'),
      )
    expect(state()).toEqual([false, false, false])
    type('Password', 'abc')
    expect(state()).toEqual([false, false, false])
    type('Password', 'abc1')
    expect(state()).toEqual([false, true, false])
    type('Password', 'abc1-xyz')
    expect(state()).toEqual([true, true, true])
  })

  it('sends only email and password, with the email normalised', async () => {
    const onSubmit = setup()
    type('Email', '  Ann@Example.COM ')
    type('Password', 'password-1')
    type('Confirm password', 'password-1')
    submit('Create account')
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: 'ann@example.com',
        password: 'password-1',
      }),
    )
  })

  it('shows a taken email on the email field', async () => {
    setup(
      vi
        .fn()
        .mockRejectedValue({ status: StatusCodes.CONFLICT, message: 'exists' }),
    )
    type('Email', 'ann@example.com')
    type('Password', 'password-1')
    type('Confirm password', 'password-1')
    submit('Create account')
    expect(
      await screen.findByText(/An account with this email already exists/),
    ).toBeTruthy()
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe(
      'true',
    )
  })

  it("shows the server's password rule errors", async () => {
    setup(
      vi.fn().mockRejectedValue({
        status: StatusCodes.UNPROCESSABLE_ENTITY,
        message: 'Validation failed',
        details: {
          detail: [
            {
              loc: ['body', 'password'],
              msg: 'Value error, Password must contain at least one number',
            },
          ],
        },
      }),
    )
    type('Email', 'ann@example.com')
    type('Password', 'password-1')
    type('Confirm password', 'password-1')
    submit('Create account')
    expect(
      await screen.findByText('Password must contain at least one number'),
    ).toBeTruthy()
  })

  it('toggles password visibility for both fields', () => {
    setup()
    const pw = screen.getByLabelText('Password')
    const confirm = screen.getByLabelText('Confirm password')
    expect([pw.type, confirm.type]).toEqual(['password', 'password'])
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect([pw.type, confirm.type]).toEqual(['text', 'text'])
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(pw.type).toBe('password')
  })
})

describe('login form', () => {
  it('requires both fields but not the signup rules', async () => {
    const onSubmit = vi.fn().mockResolvedValue()
    render(<AuthForm mode="login" onSubmit={onSubmit} />)
    expect(screen.queryByLabelText('Confirm password')).toBeNull()
    expect(
      screen.queryByRole('list', { name: 'Password requirements' }),
    ).toBeNull()

    submit('Log in')
    expect(await screen.findByText('Enter your email')).toBeTruthy()
    expect(screen.getByText('Enter your password')).toBeTruthy()

    // Older passwords that predate the rules can still log in.
    type('Email', 'ann@example.com')
    type('Password', 'oldpass')
    submit('Log in')
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        email: 'ann@example.com',
        password: 'oldpass',
      }),
    )
  })

  it('shows wrong credentials and network errors above the form', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce({
        status: StatusCodes.UNAUTHORIZED,
        message: 'Incorrect email or password',
      })
      .mockRejectedValueOnce({
        code: 'NETWORK_ERROR',
        message: 'Network Error',
      })
    render(<AuthForm mode="login" onSubmit={onSubmit} />)
    type('Email', 'ann@example.com')
    type('Password', 'wrong')
    submit('Log in')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Incorrect email or password.',
    )
    submit('Log in')
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(
        /Cannot reach the server/,
      ),
    )
  })
})
