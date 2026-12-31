/**
 * PathFilterField Component
 *
 * The text field for the path of the edge filter. It writes to the filter shortly after the
 * last key, and follows the filter when the path is set from elsewhere.
 */

import { useEffect, useRef, useState } from 'react'
import { MAX_PATH_LENGTH } from '../edgeFilterParams'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { usePathMatchesNothing } from '../hooks/useEdgeCounts'

const TYPING_PAUSE_MS = 150

export function PathFilterField() {
  const [text, setText] = useState(() => useEdgeFilterStore.getState().filter.path)
  const setPath = useEdgeFilterStore((s) => s.setPath)
  const matchesNothing = usePathMatchesNothing()
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Whatever sets the path replaces the text, and a text still waiting is never written
  useEffect(() => {
    const unsubscribe = useEdgeFilterStore.subscribe((state, previous) => {
      if (state.pathRevision === previous.pathRevision) return
      clearTimeout(pending.current)
      setText(state.filter.path)
    })
    return () => {
      unsubscribe()
      clearTimeout(pending.current)
    }
  }, [])

  const type = (value: string) => {
    setText(value)
    clearTimeout(pending.current)
    pending.current = setTimeout(() => setPath(value), TYPING_PAUSE_MS)
  }

  return (
    <div className="px-2 py-1 space-y-1">
      <input
        type="text"
        value={text}
        maxLength={MAX_PATH_LENGTH}
        onChange={(event) => type(event.target.value)}
        placeholder="Path, e.g. packages/api"
        aria-label="Filter connections by path"
        className="w-full px-2 py-1 rounded border border-gray-600 bg-gray-700 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
      />
      <p role="status" className="text-xs text-amber-400">
        {matchesNothing && 'No connection touches this path'}
      </p>
    </div>
  )
}
