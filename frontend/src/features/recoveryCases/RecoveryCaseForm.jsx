import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { todayIso } from '../../utils/format'
import { CATEGORIES, CATEGORY_VALUES } from '../items/categories'

const schema = z.object({
  title: z.string().trim().min(3, 'At least 3 characters').max(120),
  category: z.enum(CATEGORY_VALUES, { error: 'Pick a category' }),
  description: z
    .string()
    .trim()
    .min(10, 'Describe it in at least 10 characters')
    .max(2000),
  location: z.string().trim().min(2, 'Where did you lose it?').max(200),
  lost_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
    .refine((v) => v <= todayIso(), 'The date cannot be in the future'),
})

const FIELDS = ['title', 'category', 'description', 'location', 'lost_on']

export function RecoveryCaseForm({
  initialCase,
  onSubmit,
  submitting,
  submitLabel,
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: initialCase
      ? Object.fromEntries(FIELDS.map((f) => [f, initialCase[f]]))
      : {
          title: '',
          category: '',
          description: '',
          location: '',
          lost_on: todayIso(),
        },
  })

  return (
    <form noValidate className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
      <Field label="What did you lose?" error={errors.title?.message}>
        {(a11y) => (
          <Input
            {...a11y}
            placeholder="e.g. Black leather wallet"
            {...register('title')}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" error={errors.category?.message}>
          {(a11y) => (
            <Select {...a11y} {...register('category')}>
              <option value="" disabled>
                Choose…
              </option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="When did you lose it?" error={errors.lost_on?.message}>
          {(a11y) => (
            <Input
              {...a11y}
              type="date"
              max={todayIso()}
              {...register('lost_on')}
            />
          )}
        </Field>
      </div>
      <Field
        label="Where did you lose it?"
        error={errors.location?.message}
        hint="The place you last had it. Used to find items found nearby."
      >
        {(a11y) => (
          <Input
            {...a11y}
            placeholder="e.g. Main library, 2nd floor"
            {...register('location')}
          />
        )}
      </Field>
      <Field
        label="Description"
        error={errors.description?.message}
        hint="Colour, brand, what was inside, marks. Only you and finders you claim from see this."
      >
        {(a11y) => <Textarea {...a11y} rows={4} {...register('description')} />}
      </Field>
      <Button type="submit" loading={submitting} className="w-full sm:w-auto">
        {submitLabel}
      </Button>
    </form>
  )
}
