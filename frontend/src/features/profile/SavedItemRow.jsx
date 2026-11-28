import { useState } from 'react'
import { Link } from 'react-router'

import { Bookmark, Pencil } from 'lucide-react'

import { Button } from '../../components/ui/Button'
import { Textarea } from '../../components/ui/Field'
import { formatDate } from '../../utils/format'
import { ItemImage } from '../items/ItemImage'
import { ItemStatusBadge } from '../items/ItemStatusBadge'

const NOTE_MAX = 500

/** One saved item with its private note (editable) and a remove button. */
export function SavedItemRow({ saved, onSaveNote, onRemove, busy }) {
  const { item, note } = saved
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note)
  const tooLong = draft.trim().length > NOTE_MAX

  const submit = async (e) => {
    e.preventDefault()
    if (tooLong) return
    if (await onSaveNote(draft.trim())) setEditing(false)
  }

  return (
    <li className="flex gap-4 p-4">
      <ItemImage
        item={item}
        className="size-16 shrink-0 rounded-lg [&_svg]:size-6"
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/items/${item.id}`}
            className="font-medium hover:text-brand-700 hover:underline"
          >
            {item.title}
          </Link>
          <ItemStatusBadge status={item.status} />
        </div>
        <p className="text-sm text-muted">
          {item.location} · found {formatDate(item.found_on)}
        </p>
        {editing ? (
          <form onSubmit={submit} className="space-y-2">
            <Textarea
              aria-label={`Note for ${item.title}`}
              aria-invalid={tooLong || undefined}
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Only you can see this note"
              autoFocus
            />
            <p className={`text-xs ${tooLong ? 'text-red-600' : 'text-muted'}`}>
              {draft.trim().length}/{NOTE_MAX}
            </p>
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={busy} disabled={tooLong}>
                Save note
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(note)
                  setEditing(false)
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {note ? (
              <p className="whitespace-pre-line rounded-lg bg-canvas px-3 py-2 text-sm">
                {note}
              </p>
            ) : (
              <p className="text-sm text-muted italic">No note</p>
            )}
            <button
              type="button"
              onClick={() => {
                setDraft(note)
                setEditing(true)
              }}
              className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
              aria-label={`Edit note for ${item.title}`}
            >
              <Pencil className="size-3.5" aria-hidden />{' '}
              {note ? 'Edit' : 'Add note'}
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="self-start rounded-full p-2 text-brand-700 hover:bg-brand-50"
        aria-label={`Remove ${item.title} from saved items`}
        title="Remove from saved items"
      >
        <Bookmark className="size-4" fill="currentColor" aria-hidden />
      </button>
    </li>
  )
}
