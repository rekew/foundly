import { Badge } from '@/components/ui/badge'

const config = {
  pending: { tone: 'warning', label: 'Pending review' },
  approved: { tone: 'success', label: 'Approved' },
  rejected: { tone: 'danger', label: 'Not approved' },
}

export function ClaimStatusBadge({ status }) {
  const { tone, label } = config[status] ?? config.pending
  return <Badge variant={tone}>{label}</Badge>
}
