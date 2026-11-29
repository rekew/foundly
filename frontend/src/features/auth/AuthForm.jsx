import { useState } from 'react'

import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlert, CircleCheck, CircleX, Eye, EyeOff } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authErrorToForm } from './authErrors'
import { checkPassword, PASSWORD_MAX, PASSWORD_RULES } from './passwordRules'

const email = z
  .string()
  .trim()
  .min(1, 'Enter your email')
  .pipe(z.email('Enter a valid email address'))

const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
})

const registerSchema = z
  .object({
    email,
    password: z
      .string()
      .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`)
      .superRefine((value, ctx) => {
        const missing = PASSWORD_RULES.filter((rule) => !rule.test(value))
        if (missing.length > 0) {
          ctx.addIssue({
            code: 'custom',
            message: `Password needs: ${missing
              .map((r) => r.label.replace(/ \(.*\)$/, '').toLowerCase())
              .join(', ')}`,
          })
        }
      }),
    confirm: z.string().min(1, 'Confirm your password'),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  })

function PasswordChecklist({ control }) {
  const password = useWatch({ control, name: 'password' }) ?? ''
  return (
    <ul className="space-y-1 text-sm" aria-label="Password requirements">
      {checkPassword(password).map((rule) => (
        <li
          key={rule.id}
          className={`flex items-center gap-1.5 ${rule.met ? 'text-emerald-700' : 'text-muted'}`}
        >
          {rule.met ? (
            <CircleCheck className="size-4" aria-hidden />
          ) : (
            <CircleX className="size-4" aria-hidden />
          )}
          <span>
            {rule.label}
            <span className="sr-only">
              {rule.met ? ' (met)' : ' (missing)'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

function PasswordInput({ a11y, show, onToggle, ...props }) {
  return (
    <div className="relative">
      <Input
        {...a11y}
        {...props}
        type={show ? 'text' : 'password'}
        className="pr-10"
      />
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
      </button>
    </div>
  )
}

/**
 * Login or signup form. `onSubmit({ email, password })` returns a promise;
 * if it rejects, the error is shown on the matching field or above the form.
 */
export function AuthForm({ mode, onSubmit, submitting }) {
  const isRegister = mode === 'register'
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(isRegister ? registerSchema : loginSchema),
    defaultValues: { email: '', password: '', confirm: '' },
  })

  const submit = async ({ email: address, password }) => {
    try {
      await onSubmit({ email: address.toLowerCase(), password })
    } catch (error) {
      const { field, message } = authErrorToForm(error, mode)
      setError(
        field,
        { type: 'server', message },
        { shouldFocus: field !== 'root' },
      )
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
      {errors.root && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {errors.root.message}
        </p>
      )}
      <FormField label="Email" error={errors.email?.message}>
        {(a11y) => (
          <Input
            {...a11y}
            type="email"
            autoComplete="email"
            {...register('email')}
          />
        )}
      </FormField>
      <FormField
        label="Password"
        error={isRegister ? undefined : errors.password?.message}
      >
        {(a11y) => (
          <PasswordInput
            a11y={a11y}
            show={showPassword}
            onToggle={() => setShowPassword((s) => !s)}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            {...register('password')}
          />
        )}
      </FormField>
      {isRegister && (
        <>
          <PasswordChecklist control={control} />
          {errors.password && (
            <p className="text-sm text-red-600" role="alert">
              {errors.password.message}
            </p>
          )}
          <FormField label="Confirm password" error={errors.confirm?.message}>
            {(a11y) => (
              <Input
                {...a11y}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('confirm')}
              />
            )}
          </FormField>
        </>
      )}
      <Button type="submit" loading={submitting} className="w-full">
        {isRegister ? 'Create account' : 'Log in'}
      </Button>
    </form>
  )
}
