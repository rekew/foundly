import { Navigate, useNavigate, useParams } from 'react-router'

import { StatusCodes } from 'http-status-codes'
import { toast } from 'sonner'

import { LoadingState } from '@/components/common/LoadingState'
import { ErrorState } from '../components/common/ErrorState'
import {
  useCreateCase,
  useRecoveryCase,
  useUpdateCase,
} from '../features/recoveryCases/queries'
import { RecoveryCaseForm } from '../features/recoveryCases/RecoveryCaseForm'
import { getErrorMessage } from '../utils/errors'

function FormShell({ title, subtitle, children }) {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>
      <div className="rounded-2xl border border-line bg-white p-6 sm:p-8">
        {children}
      </div>
    </div>
  )
}

export function NewReportPage() {
  const navigate = useNavigate()
  const createCase = useCreateCase()
  return (
    <FormShell
      title="Report a lost item"
      subtitle="Describe what you lost. We'll match it against items people have found."
    >
      <RecoveryCaseForm
        submitLabel="Find matches"
        submitting={createCase.isPending}
        onSubmit={(values) =>
          createCase.mutate(values, {
            onSuccess: (created) => {
              toast.success('Report saved. Here are possible matches.')
              navigate(`/reports/${created.id}`)
            },
            onError: (error) => toast.error(getErrorMessage(error)),
          })
        }
      />
    </FormShell>
  )
}

export function EditReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const report = useRecoveryCase(id)
  const updateCase = useUpdateCase(id)

  if (report.isLoading) return <LoadingState />
  if (report.isError) {
    return report.error?.status === StatusCodes.NOT_FOUND ? (
      <Navigate to="/reports" replace />
    ) : (
      <ErrorState error={report.error} onRetry={report.retry} />
    )
  }
  if (report.data.status === 'recovered') {
    return <Navigate to={`/reports/${id}`} replace />
  }

  return (
    <FormShell
      title="Edit report"
      subtitle="Changing the category, date or place updates the matches."
    >
      <RecoveryCaseForm
        initialCase={report.data}
        submitLabel="Save changes"
        submitting={updateCase.isPending}
        onSubmit={(values) =>
          updateCase.mutate(values, {
            onSuccess: () => {
              toast.success('Report updated')
              navigate(`/reports/${id}`)
            },
            onError: (error) => toast.error(getErrorMessage(error)),
          })
        }
      />
    </FormShell>
  )
}
