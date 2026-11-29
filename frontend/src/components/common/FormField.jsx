import { useId } from 'react'

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field'

/**
 * A labelled form control built from the shadcn/ui Field parts. The control
 * is rendered by `children`, which receives the props that connect it to the
 * label, error and hint (`id`, `aria-invalid`, `aria-describedby`):
 *
 *   <FormField label="Email" error={errors.email?.message}>
 *     {(a11y) => <Input {...a11y} {...register('email')} />}
 *   </FormField>
 */
export function FormField({ label, error, hint, children }) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <Field data-invalid={error ? true : undefined} className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      ) : null}
    </Field>
  )
}
