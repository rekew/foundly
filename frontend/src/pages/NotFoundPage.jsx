import { Link } from 'react-router'

import { MapPinOff } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '../components/common/EmptyState'

export function NotFoundPage() {
  return (
    <EmptyState
      icon={MapPinOff}
      title="This page got lost"
      action={
        <Link to="/" className={buttonVariants()}>
          Back to Foundly
        </Link>
      }
    >
      We couldn't find the page you were looking for.
    </EmptyState>
  )
}
