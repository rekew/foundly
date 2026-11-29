import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import {
  ArrowRight,
  Camera,
  Handshake,
  MessageSquareText,
  Search,
} from 'lucide-react'

import { LoadingState } from '@/components/common/LoadingState'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { useCurrentUser } from '../features/auth/queries'
import { CATEGORIES } from '../features/items/categories'
import { ItemCard } from '../features/items/ItemCard'
import { useItems } from '../features/items/queries'

/** The newest open items, shown as a preview of the full list. */
const RECENT_QUERY = {
  status: 'open',
  sort: 'created_at',
  order: 'desc',
  limit: 8,
  offset: 0,
}

const STEPS = [
  {
    icon: Camera,
    title: 'Finders report it',
    text: 'Whoever picks something up posts where and when they found it.',
  },
  {
    icon: MessageSquareText,
    title: 'You claim it',
    text: 'Spot your item and describe something only the owner would know.',
  },
  {
    icon: Handshake,
    title: 'It gets home',
    text: 'Once the finder approves, you both get each other’s contact details.',
  },
]

function SectionHeader({ id, title, to, linkLabel }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {to && (
        <Link
          to={to}
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
        >
          {linkLabel} <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  )
}

export function HomePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useCurrentUser()
  const [term, setTerm] = useState('')
  const recent = useItems(RECENT_QUERY)

  // Searches used to live on the home page; keep old shared links working.
  if (location.search) {
    return <Navigate to={`/items${location.search}`} replace />
  }

  const onSearch = (e) => {
    e.preventDefault()
    const q = term.trim()
    navigate(q ? `/items?${new URLSearchParams({ q })}` : '/items')
  }

  const openCount = recent.data?.total

  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-gradient-to-br from-brand-600 to-brand-900 px-6 py-10 text-white sm:px-10 sm:py-14">
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Lost something? Someone may have already found it.
        </h1>
        <p className="mt-3 max-w-xl text-brand-100">
          Search items reported by people who found them. If you spot yours,
          send a claim and the finder will get in touch.
        </p>
        <form
          role="search"
          className="mt-6 flex max-w-xl gap-2"
          onSubmit={onSearch}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Wallet, keys, “blue backpack”, a place…"
              aria-label="Search found items"
              className="h-12 pl-9 text-base"
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="h-12 bg-white !text-brand-700 hover:bg-brand-50"
          >
            Search
          </Button>
        </form>
        <p className="mt-5 text-sm text-brand-100" aria-live="polite">
          {openCount != null && (
            <>
              {openCount} {openCount === 1 ? 'item is' : 'items are'} waiting
              for their owners.{' '}
            </>
          )}
          <Link
            to={user ? '/items/new' : '/register?next=/items/new'}
            className="font-medium text-white underline underline-offset-2"
          >
            Found something? Report it
          </Link>
        </p>
      </section>

      <section aria-labelledby="categories">
        <SectionHeader
          id="categories"
          title="Browse by category"
          to="/items"
          linkLabel="All found items"
        />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map(({ value, label, icon: Icon }) => (
            <li key={value}>
              <Link
                to={`/items?category=${value}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm font-medium transition-colors hover:border-brand-200 hover:text-brand-700"
              >
                <Icon className="size-5 shrink-0 text-brand-600" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="recent">
        <SectionHeader
          id="recent"
          title="Recently found"
          to="/items?sort=created_at"
          linkLabel="See all"
        />
        {recent.isLoading ? (
          <LoadingState />
        ) : recent.isError ? (
          <ErrorState error={recent.error} onRetry={recent.retry} />
        ) : recent.isEmpty ? (
          <EmptyState title="Nothing reported yet">
            New items are reported every day. Check back soon.
          </EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recent.data.items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="how-it-works">
        <h2
          id="how-it-works"
          className="mb-4 text-lg font-semibold tracking-tight"
        >
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              className="rounded-2xl border border-line bg-white p-5"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-brand-50 p-2 text-brand-600">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-xs font-medium text-muted">
                  Step {i + 1}
                </span>
              </div>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/items" className={buttonVariants()}>
            Browse found items
          </Link>
          <Link to="/about" className={buttonVariants({ variant: 'outline' })}>
            Learn more
          </Link>
        </div>
      </section>
    </div>
  )
}
