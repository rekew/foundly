import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { FormField } from '@/components/common/FormField'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'

const schema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Add a few details only the owner would know (10+ characters)')
    .max(2000),
  reportId: z.string(),
})

/**
 * `onSubmit(message, reportId)` should resolve to `true` when the claim was
 * sent, so the form can clear itself; feedback (toasts) is the caller's job.
 *
 * `reports` are the user's searching lost-item reports; when given, the claim
 * can be linked to one (`defaultReportId` is preselected).
 */
export function ClaimForm({
  onSubmit,
  submitting,
  reports = [],
  defaultReportId = null,
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      message: '',
      reportId: defaultReportId ? String(defaultReportId) : '',
    },
  })

  const submit = async ({ message, reportId }) => {
    if (await onSubmit(message, reportId ? Number(reportId) : null)) reset()
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
      <FormField
        label="Why is this yours?"
        error={errors.message?.message}
        hint="Describe something that isn't in the listing: contents, marks, a name, where you lost it."
      >
        {(a11y) => <Textarea {...a11y} rows={4} {...register('message')} />}
      </FormField>
      {reports.length > 0 && (
        <FormField
          label="Link to your lost item report"
          hint="The finder sees your report next to the claim, and the report tracks the outcome."
        >
          {(a11y) => (
            <NativeSelect {...a11y} {...register('reportId')}>
              <option value="">Don&apos;t link a report</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      )}
      <Button type="submit" loading={submitting} className="w-full">
        Claim this item
      </Button>
    </form>
  )
}
