import { Badge } from '@/components/ui/badge'

export function ItemStatusBadge({ status }) {
  return status === 'returned' ? (
    <Badge variant="success">Returned to owner</Badge>
  ) : (
    <Badge variant="secondary">Waiting for owner</Badge>
  )
}
