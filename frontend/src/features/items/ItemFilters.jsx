import { useState } from 'react'

import { X } from 'lucide-react'

import { FormField } from '@/components/common/FormField'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { useDebouncedSearch } from '../../hooks/useDebouncedSearch'
import { PAGE_SIZES } from '../../store'
import { SORT_OPTIONS } from './searchParams'

const sortValue = ({ sort, order }) => `${sort}:${order}`

/**
 * Filter, sort and page-size controls for the browse page. Purely
 * presentational: values come from `filters` and every change goes through
 * `onChange(changes)`.
 */
export function ItemFilters({
  filters,
  onChange,
  onPageSizeChange,
  onClear,
  activeFilterCount,
}) {
  const location = useDebouncedSearch(filters.location, (term) =>
    onChange({ location: term }),
  )
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
      <div className="lg:col-span-2">
        <FormField label="Location">
          {(a11y) => (
            <Input
              {...a11y}
              type="search"
              value={location.draft}
              onChange={(e) => location.setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && location.flush()}
              placeholder="Library, gym, bus 12…"
            />
          )}
        </FormField>
      </div>
      <FormField label="Found from">
        {(a11y) => (
          <Input
            {...a11y}
            type="date"
            value={filters.from}
            max={filters.to || today}
            onChange={(e) => onChange({ from: e.target.value })}
          />
        )}
      </FormField>
      <FormField label="Found to">
        {(a11y) => (
          <Input
            {...a11y}
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            max={today}
            onChange={(e) => onChange({ to: e.target.value })}
          />
        )}
      </FormField>
      <FormField label="Photo">
        {(a11y) => (
          <NativeSelect
            {...a11y}
            value={filters.photo}
            onChange={(e) => onChange({ photo: e.target.value })}
          >
            <option value="">Any</option>
            <option value="yes">With photo</option>
            <option value="no">Without photo</option>
          </NativeSelect>
        )}
      </FormField>
      <FormField label="Sort by">
        {(a11y) => (
          <NativeSelect
            {...a11y}
            value={sortValue(filters)}
            onChange={(e) => {
              const [sort, order] = e.target.value.split(':')
              onChange({ sort, order })
            }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={sortValue(o)} value={sortValue(o)}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <div className="flex items-end justify-between gap-3 sm:col-span-2 lg:col-span-6">
        <label className="flex items-center gap-2 text-sm text-muted">
          Per page
          <NativeSelect
            size="sm"
            value={filters.pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="text-ink"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </NativeSelect>
        </label>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
          >
            <X className="size-4" aria-hidden />
            Clear filters ({activeFilterCount})
          </button>
        )}
      </div>
    </div>
  )
}
