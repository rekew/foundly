import { Check } from 'lucide-react'

import { CASE_STEPS, getCaseStep } from './caseStatus'

/** Reported → Claimed a match → Recovered, with the current step marked. */
export function CaseProgress({ status }) {
  const current = getCaseStep(status)
  if (current === -1) return null
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {CASE_STEPS.map((step, index) => {
        const done = index < current || status === 'recovered'
        const active = index === current
        return (
          <li
            key={step.status}
            className="flex flex-1 items-center gap-2"
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                done
                  ? 'bg-emerald-600 text-white'
                  : active
                    ? 'bg-brand-600 text-white'
                    : 'bg-black/5 text-muted'
              }`}
            >
              {done ? <Check className="size-4" aria-hidden /> : index + 1}
            </span>
            <span
              className={`text-sm ${active || done ? 'font-medium text-ink' : 'text-muted'}`}
            >
              {step.label}
            </span>
            {index < CASE_STEPS.length - 1 && (
              <span className="h-px flex-1 bg-line" aria-hidden />
            )}
          </li>
        )
      })}
    </ol>
  )
}
