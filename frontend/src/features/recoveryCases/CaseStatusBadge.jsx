import { Badge } from '@/components/ui/badge'
import { CASE_STATUS } from './caseStatus'

export function CaseStatusBadge({ status }) {
  const { tone, label } = CASE_STATUS[status] ?? CASE_STATUS.searching
  return <Badge variant={tone}>{label}</Badge>
}
