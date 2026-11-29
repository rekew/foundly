import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'

import { LogOut, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { LoadingState } from '@/components/common/LoadingState'
import { buttonVariants } from '@/components/ui/button'
import { RouteErrorBoundary } from '../../components/common/RouteErrorBoundary'
import { useCurrentUser, useLogout } from '../../features/auth/queries'
import { ConnectionStatus } from '../../features/pwa/ConnectionStatus'
import { InstallButton } from '../../features/pwa/InstallButton'

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold text-ink">
      <img src="/favicon.svg" alt="" className="size-7" />
      <span className="text-lg tracking-tight">Foundly</span>
    </Link>
  )
}

const navLinkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive ? 'bg-black/5 text-ink' : 'text-muted hover:text-ink'
  }`

export function RootLayout() {
  const { user, isLoading } = useCurrentUser()
  const logout = useLogout()
  const navigate = useNavigate()
  const location = useLocation()

  // Leave the current page first: if it's protected, clearing the session
  // while still on it would bounce to the login form instead of home.
  const onLogout = () => {
    navigate('/')
    logout.mutate(undefined, {
      onSettled: () => toast.success('Logged out'),
    })
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
          <Logo />
          <nav className="ml-4 hidden items-center gap-1 sm:flex">
            <NavLink to="/" end className={navLinkClass}>
              Browse
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About
            </NavLink>
            {user && (
              <>
                <NavLink to="/reports" className={navLinkClass}>
                  My lost items
                </NavLink>
                <NavLink to="/dashboard" className={navLinkClass}>
                  My activity
                </NavLink>
              </>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {!isLoading && user && (
              <>
                <Link
                  to="/items/new"
                  className={buttonVariants({ size: 'sm' })}
                >
                  <Plus className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Report found item</span>
                  <span className="sm:hidden">Report</span>
                </Link>
                <NavLink
                  to="/reports"
                  className={(s) => `${navLinkClass(s)} sm:hidden`}
                >
                  Lost
                </NavLink>
                <NavLink
                  to="/dashboard"
                  className={(s) => `${navLinkClass(s)} sm:hidden`}
                >
                  Mine
                </NavLink>
                <NavLink
                  to="/profile"
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${
                      isActive
                        ? 'bg-black/5 text-ink'
                        : 'text-muted hover:text-ink'
                    }`
                  }
                  title="Your profile"
                  aria-label="Your profile"
                >
                  <span
                    className="flex size-7 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white"
                    aria-hidden
                  >
                    {user.email[0].toUpperCase()}
                  </span>
                  <span className="hidden max-w-48 truncate md:inline">
                    {user.email}
                  </span>
                </NavLink>
                <button
                  type="button"
                  onClick={onLogout}
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                  aria-label="Log out"
                >
                  <LogOut className="size-4" aria-hidden />
                </button>
              </>
            )}
            {!isLoading && !user && (
              <>
                <Link
                  to="/login"
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                  Log in
                </Link>
                <Link to="/register" className={buttonVariants({ size: 'sm' })}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
        <ConnectionStatus />
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <RouteErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<LoadingState label="Loading page…" />}>
            <Outlet />
          </Suspense>
        </RouteErrorBoundary>
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-muted">
        Foundly helps lost things find their way home. ·{' '}
        <Link to="/about" className="underline hover:text-ink">
          About
        </Link>
        <InstallButton className="mt-3 flex mx-auto w-fit" />
      </footer>
    </div>
  )
}
