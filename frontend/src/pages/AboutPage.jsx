import { Link } from 'react-router'

import {
  Bell,
  HandHeart,
  PackageSearch,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { useItems } from '../features/items/queries'
import { InstallButton } from '../features/pwa/InstallButton'

const STEPS = [
  {
    icon: HandHeart,
    title: 'Someone finds it',
    text: 'Finders post what they found, where and when. Listings are public so anyone can search them.',
  },
  {
    icon: PackageSearch,
    title: 'You report what you lost',
    text: 'Describe your item and where you lost it. Foundly ranks found items that could be yours and explains why.',
  },
  {
    icon: SearchCheck,
    title: 'You claim it',
    text: 'Tell the finder something only the owner would know. They see your claim next to your report.',
  },
  {
    icon: Bell,
    title: 'You get it back',
    text: 'When the finder approves, you both see each other’s email to arrange the hand-over. Your report is marked recovered.',
  },
]

function LiveCount({ label, status }) {
  // limit=1: we only need the total, which the API returns with every page.
  const query = useItems({ status, limit: 1, offset: 0 })
  return (
    <div className="rounded-2xl border border-line bg-white p-5 text-center">
      <p className="text-3xl font-semibold text-brand-700" aria-live="polite">
        {query.isSuccess ? query.data.total : '–'}
      </p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  )
}

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <section className="space-y-4 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          About Foundly
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-muted">
          Foundly connects people who find things with the people who lost them.
          Finders post what they picked up, owners describe what they lost, and
          Foundly matches the two.
        </p>
      </section>

      <section aria-labelledby="numbers" className="space-y-3">
        <h2 id="numbers" className="sr-only">
          Foundly in numbers
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <LiveCount label="Items waiting for their owner" status="open" />
          <LiveCount label="Items returned to their owner" status="returned" />
        </div>
      </section>

      <section aria-labelledby="how" className="space-y-5">
        <h2 id="how" className="text-2xl font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {STEPS.map(({ icon: Icon, title, text }, index) => (
            <li
              key={title}
              className="flex gap-4 rounded-2xl border border-line bg-white p-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icon className="size-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-semibold">
                  {index + 1}. {title}
                </h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="privacy"
        className="flex gap-4 rounded-2xl bg-brand-50 p-6"
      >
        <ShieldCheck className="size-6 shrink-0 text-brand-700" aria-hidden />
        <div>
          <h2 id="privacy" className="font-semibold text-brand-900">
            Your details stay private
          </h2>
          <p className="mt-1 text-sm text-brand-900/80">
            Email addresses are only shared between a finder and a claimant once
            a claim is approved. Lost item reports, saved items and notes are
            visible only to you.
          </p>
        </div>
      </section>

      <section className="flex flex-wrap justify-center gap-3">
        <Link to="/items" className={buttonVariants()}>
          Browse found items
        </Link>
        <Link
          to="/reports/new"
          className={buttonVariants({ variant: 'outline' })}
        >
          Report a lost item
        </Link>
        <InstallButton size="md" />
      </section>
    </div>
  )
}
