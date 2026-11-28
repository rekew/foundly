import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * A search box that commits its value after the user stops typing.
 *
 * `value` is the committed search term (usually from the URL) and `onSearch`
 * is called with the new, trimmed term once typing pauses for `delay` ms.
 * `onSearch` only fires when the trimmed term actually changes, so pressing
 * space or retyping the same word doesn't trigger another request.
 *
 * When `value` changes from outside (back/forward navigation, "clear
 * filters"), the draft follows it and any pending commit is dropped.
 *
 * @param {string} value
 * @param {(term: string) => void} onSearch
 * @param {{ delay?: number }} [options]
 */
export function useDebouncedSearch(value, onSearch, { delay = 400 } = {}) {
  const [draft, setDraftState] = useState(value)
  const [syncedValue, setSyncedValue] = useState(value)
  const timerRef = useRef(null)
  const draftRef = useRef(value)
  const committedRef = useRef(value)
  const onSearchRef = useRef(onSearch)

  useEffect(() => {
    onSearchRef.current = onSearch
  }, [onSearch])

  // Adopt outside changes to `value` during render, before paint. `commit`
  // marks its own term as synced up front, so our own commits don't reset the
  // draft and the user keeps what they're still typing (e.g. "wallet ").
  if (value !== syncedValue) {
    setSyncedValue(value)
    setDraftState(value)
  }

  useEffect(() => {
    if (value === committedRef.current) return
    committedRef.current = value
    draftRef.current = value
    clearTimeout(timerRef.current)
  }, [value])

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const commit = useCallback(() => {
    clearTimeout(timerRef.current)
    const term = draftRef.current.trim()
    if (term === committedRef.current) return
    committedRef.current = term
    setSyncedValue(term)
    onSearchRef.current(term)
  }, [])

  const setDraft = useCallback(
    (next) => {
      draftRef.current = next
      setDraftState(next)
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(commit, delay)
    },
    [commit, delay],
  )

  const cancel = useCallback(() => clearTimeout(timerRef.current), [])

  return {
    draft,
    setDraft,
    /** Commit right away (e.g. on Enter / submit). */
    flush: commit,
    cancel,
    /** True while the typed term differs from the committed one. */
    isPending: draft.trim() !== value,
  }
}
