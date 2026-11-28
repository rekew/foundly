import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '../../components/ui/Button'
import { Field, Textarea } from '../../components/ui/Field'

const schema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Add a few details only the owner would know (10+ characters)')
    .max(2000),
})

/**
 * `onSubmit(message)` should resolve to `true` when the claim was sent, so the
 * form can clear itself; feedback (toasts) is the caller's job.
 */
export function ClaimForm({ onSubmit, submitting }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { message: '' } })

  const submit = async ({ message }) => {
    if (await onSubmit(message)) reset()
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
      <Field
        label="Why is this yours?"
        error={errors.message?.message}
        hint="Describe something that isn't in the listing: contents, marks, a name, where you lost it."
      >
        {(a11y) => <Textarea {...a11y} rows={4} {...register('message')} />}
      </Field>
      <Button type="submit" loading={submitting} className="w-full">
        Claim this item
      </Button>
    </form>
  )
}
