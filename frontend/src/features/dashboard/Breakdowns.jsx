import { Link } from 'react-router'

import { getCategory } from '../items/categories'

/** Width of a bar as a percentage of the largest value (0 stays empty). */
const share = (value, max) => (max > 0 ? `${(value / max) * 100}%` : '0%')

const monthLabel = (month, style = 'short') =>
  new Date(`${month}-01T00:00:00`).toLocaleString('en', {
    month: style,
    ...(style === 'long' && { year: 'numeric' }),
  })

export function Panel({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Legend({ entries }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted">
      {entries.map(({ label, swatch }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-sm ${swatch}`} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  )
}

/**
 * Found items per category, split into still open and returned. Each row
 * links to the list below filtered to that category.
 */
export function CategoryBreakdown({ rows, linkFor }) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">No found items yet.</p>
  }
  const max = Math.max(...rows.map((r) => r.total))
  return (
    <>
      <Legend
        entries={[
          { label: 'Open', swatch: 'bg-brand-600' },
          { label: 'Returned', swatch: 'bg-brand-200' },
        ]}
      />
      <ul className="space-y-1">
        {rows.map((row) => {
          const { label, icon: Icon } = getCategory(row.category)
          return (
            <li key={row.category}>
              <Link
                to={linkFor(row.category)}
                title={`${label}: ${row.open} open, ${row.returned} returned`}
                className="group block rounded-lg px-2 py-1.5 hover:bg-canvas"
              >
                <span className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-medium group-hover:text-brand-700">
                    <Icon className="size-4 text-muted" aria-hidden />
                    {label}
                  </span>
                  <span className="text-muted tabular-nums">
                    {row.total}
                    <span className="sr-only">
                      {' '}
                      items: {row.open} open, {row.returned} returned
                    </span>
                  </span>
                </span>
                <span
                  className="mt-1 flex h-2 gap-0.5"
                  style={{ width: share(row.total, max) }}
                  aria-hidden
                >
                  {row.open > 0 && (
                    <span
                      className="rounded-sm bg-brand-600"
                      style={{ flexGrow: row.open }}
                    />
                  )}
                  {row.returned > 0 && (
                    <span
                      className="rounded-sm bg-brand-200"
                      style={{ flexGrow: row.returned }}
                    />
                  )}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}

const CLAIM_LABELS = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Not approved',
}

/** My claims per status; each row filters the claims list below. */
export function ClaimStatusBreakdown({ rows, linkFor }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0)
  if (total === 0) {
    return (
      <p className="text-sm text-muted">
        You haven't claimed anything yet.{' '}
        <Link
          to="/items"
          className="font-medium text-brand-700 hover:underline"
        >
          Browse found items
        </Link>
      </p>
    )
  }
  const max = Math.max(...rows.map((r) => r.count))
  return (
    <ul className="space-y-1">
      {rows.map((row) => (
        <li key={row.status}>
          <Link
            to={linkFor(row.status)}
            title={`${CLAIM_LABELS[row.status]}: ${row.count} of ${total}`}
            className="group block rounded-lg px-2 py-1.5 hover:bg-canvas"
          >
            <span className="flex items-center justify-between gap-2 text-sm">
              <span className="font-medium group-hover:text-brand-700">
                {CLAIM_LABELS[row.status]}
              </span>
              <span className="text-muted tabular-nums">
                {row.count}
                <span className="sr-only"> claims</span>
                <span aria-hidden>
                  {' '}
                  · {Math.round((row.count / total) * 100)}%
                </span>
              </span>
            </span>
            <span className="mt-1 block h-2" aria-hidden>
              {row.count > 0 && (
                <span
                  className="block h-full rounded-sm bg-brand-600"
                  style={{ width: share(row.count, max) }}
                />
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Items I found per month over the last six months, as a column chart. */
export function MonthlyBreakdown({ rows }) {
  const max = Math.max(...rows.map((r) => r.count))
  return (
    <>
      <ol
        className="flex h-36 items-end gap-2"
        aria-label="Items found per month"
      >
        {rows.map((row) => (
          <li
            key={row.month}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            title={`${monthLabel(row.month, 'long')}: ${row.count} found`}
          >
            <span className="text-xs text-muted tabular-nums">
              {row.count}
              <span className="sr-only">
                {' '}
                items found in {monthLabel(row.month, 'long')}
              </span>
            </span>
            <span
              className="w-full max-w-10 rounded-t-sm bg-brand-600"
              style={{ height: max > 0 ? `${(row.count / max) * 75}%` : 0 }}
              aria-hidden
            />
          </li>
        ))}
      </ol>
      <div className="mt-1 flex gap-2 border-t border-line pt-1" aria-hidden>
        {rows.map((row) => (
          <span
            key={row.month}
            className="flex-1 text-center text-xs text-muted"
          >
            {monthLabel(row.month)}
          </span>
        ))}
      </div>
    </>
  )
}
