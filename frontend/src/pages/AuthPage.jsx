import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'

import { toast } from 'sonner'

import { LoadingState } from '@/components/common/LoadingState'
import { AuthForm } from '../features/auth/AuthForm'
import { useCurrentUser, useLogin, useRegister } from '../features/auth/queries'

function safeNext(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

export function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const navigate = useNavigate()
  const { user, isLoading } = useCurrentUser()
  const login = useLogin()
  const registerUser = useRegister()
  const mutation = isRegister ? registerUser : login

  // While the saved session is being checked, don't flash the form at
  // someone who is already signed in.
  if (isLoading) return <LoadingState label="Checking your session…" />
  if (user && !mutation.isPending) return <Navigate to={next} replace />

  // Errors are shown inside the form (AuthForm maps them to fields).
  const onSubmit = async (credentials) => {
    await mutation.mutateAsync(credentials)
    toast.success(isRegister ? 'Welcome to Foundly!' : 'Welcome back!')
    navigate(next, { replace: true })
  }

  const switchTo = `${isRegister ? '/login' : '/register'}${
    next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  }`

  return (
    <div className="mx-auto max-w-sm py-8">
      <div className="rounded-2xl border border-line bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">
          {isRegister ? 'Create your account' : 'Log in to Foundly'}
        </h1>
        <p className="mt-1 mb-6 text-sm text-muted">
          {isRegister
            ? 'Report items you found and claim the ones you lost.'
            : 'Good to see you again.'}
        </p>
        <AuthForm
          key={mode}
          mode={mode}
          onSubmit={onSubmit}
          submitting={mutation.isPending}
        />
      </div>
      <p className="mt-4 text-center text-sm text-muted">
        {isRegister ? 'Already have an account?' : 'New to Foundly?'}{' '}
        <Link
          to={switchTo}
          className="font-medium text-brand-700 hover:underline"
        >
          {isRegister ? 'Log in' : 'Create an account'}
        </Link>
      </p>
    </div>
  )
}
