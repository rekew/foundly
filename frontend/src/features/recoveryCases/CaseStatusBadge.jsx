import { Badge } from '../../components/ui/Badge'
import { CASE_STATUS } from './caseStatus'

export function CaseStatusBadge({ status }) {
  const { tone, label } = CASE_STATUS[status] ?? CASE_STATUS.searching
  return <Badge tone={tone}>{label}</Badge>
}
