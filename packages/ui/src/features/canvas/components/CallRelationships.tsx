/**
 * CallRelationships
 *
 * What a selected node calls and who calls it, for the detail panel. A call starts at a method,
 * function or file and never at a class, so a class shows the calls of its methods (see
 * callRelations). A file starts only the calls outside its functions, and nothing calls a file.
 * Each entry selects the other node and flies to it. A long list shows a few entries; opened, it
 * can be searched.
 */

import { useId, useMemo, useState } from 'react'
import { useCanvasStore } from '../store'
import { useEdgeIndex } from '../hooks/useEdgeIndex'
import { methodsByParent } from '../interior/methodIndex'
import { callRelations } from './callRelations'
import { getNodeIcon } from './nodeIcon'
import type { CallEntry } from './callRelations'
import type { IVMNode } from '../../../shared/types'

interface CallRelationshipsProps {
  node: IVMNode
  /** All nodes of the graph: they hold the labels */
  nodes: IVMNode[]
}

/** Entries shown while a list is closed */
const VISIBLE_ENTRIES = 5
/** Most entries an open list draws */
const MAX_OPEN_ENTRIES = 100
const MAX_LABEL = 40

const HEADING_CLASS = 'text-xs font-semibold text-gray-400 uppercase tracking-wide'

function cut(label: string): string {
  return label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL - 1)}…` : label
}

/** "Class.method" → the dimmed class part and the method part; other labels stay whole */
function splitLabel(target: IVMNode | undefined, label: string): [string, string] {
  const dot = target?.type === 'method' ? label.lastIndexOf('.') : -1
  return dot < 0 ? ['', label] : [label.slice(0, dot + 1), label.slice(dot + 1)]
}

/** The method of the selected class that the entry starts or ends at, if that is to be shown */
function ownMethodName(
  { ownId }: CallEntry,
  nodeMap: ReadonlyMap<string, IVMNode>,
  showOwn: boolean
): string {
  const own = nodeMap.get(ownId)
  return showOwn && own?.type === 'method' ? splitLabel(own, own.metadata.label)[1] : ''
}

/** Entries whose other node, or own method, has the text in its name; case is ignored */
function findEntries(
  entries: CallEntry[],
  text: string,
  nodeMap: ReadonlyMap<string, IVMNode>,
  showOwn: boolean
): CallEntry[] {
  const wanted = text.toLowerCase()
  return entries.filter((entry) =>
    [
      nodeMap.get(entry.otherId)?.metadata.label ?? entry.otherId,
      ownMethodName(entry, nodeMap, showOwn),
    ].some((name) => name.toLowerCase().includes(wanted))
  )
}

function matchSummary(count: number): string {
  if (count === 0) return 'No match'
  if (count > MAX_OPEN_ENTRIES) {
    return `${MAX_OPEN_ENTRIES} of ${count}. Type to find the others.`
  }
  return count === 1 ? '1 match' : `${count} matches`
}

function isUncertain({ metadata }: CallEntry['edge']): boolean {
  return metadata.properties?.uncertain === true
}

interface EntryProps {
  entry: CallEntry
  direction: 'calls' | 'calledBy'
  nodeMap: ReadonlyMap<string, IVMNode>
  showOwn: boolean
  onOpen: (id: string) => void
}

function Entry({ entry, direction, nodeMap, showOwn, onOpen }: EntryProps) {
  const other = nodeMap.get(entry.otherId)
  const label = other?.metadata.label ?? entry.otherId
  const [prefix] = splitLabel(other, label)
  const shown = cut(label)
  const shownPrefix = shown.slice(0, Math.min(prefix.length, shown.length))
  const ownName = ownMethodName(entry, nodeMap, showOwn)
  const arrow = direction === 'calls' ? '→' : '←'
  const verb = direction === 'calls' ? 'calls' : 'is called by'

  return (
    <li>
      <button
        type="button"
        title={label}
        onClick={() => onOpen(entry.otherId)}
        className="flex w-full min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left text-sm text-gray-200 hover:bg-gray-700/60"
      >
        {ownName && (
          <>
            <span aria-hidden="true" className="shrink-0 font-mono text-gray-300">
              {ownName} {arrow}
            </span>
            <span className="sr-only">{`${ownName} ${verb} `}</span>
          </>
        )}
        <span aria-hidden="true" className="shrink-0">
          {other ? getNodeIcon(other.type) : '❓'}
        </span>
        <span aria-hidden="true" className="min-w-0 font-mono">
          <span className="text-gray-400">{shownPrefix}</span>
          {shown.slice(shownPrefix.length)}
        </span>
        <span className="sr-only">{label}</span>
        {isUncertain(entry.edge) && (
          <>
            <span aria-hidden="true" className="shrink-0 text-yellow-300">
              ?
            </span>
            <span className="sr-only">, matched by name only</span>
          </>
        )}
      </button>
    </li>
  )
}

interface SectionProps {
  title: string
  entries: CallEntry[]
  direction: 'calls' | 'calledBy'
  nodeMap: ReadonlyMap<string, IVMNode>
  showOwn: boolean
  onOpen: (id: string) => void
}

function Section({ title, entries, ...rest }: SectionProps) {
  const headingId = useId()
  /** The text to find while the list is open; null while it is closed */
  const [query, setQuery] = useState<string | null>(null)
  const isLong = entries.length > VISIBLE_ENTRIES
  const isOpen = isLong && query !== null
  const matches = isOpen ? findEntries(entries, query, rest.nodeMap, rest.showOwn) : entries
  const drawn = matches.slice(0, isOpen ? MAX_OPEN_ENTRIES : VISIBLE_ENTRIES)
  const fieldName = `Find in ${title.toLowerCase()}`

  return (
    <div>
      <h4 id={headingId} className={HEADING_CLASS}>
        {`${title} (${entries.length})`}
      </h4>
      {isOpen && (
        <>
          <input
            type="text"
            aria-label={fieldName}
            placeholder={fieldName}
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="mt-1 w-full rounded border border-gray-600 bg-gray-800 px-2 py-1 text-sm text-gray-200"
          />
          <div role="status" className="mt-1 px-1 text-sm text-gray-400">
            {matchSummary(matches.length)}
          </div>
        </>
      )}
      {entries.length === 0 ? (
        <div className="text-sm text-gray-400 mt-1">None</div>
      ) : (
        <ul aria-labelledby={headingId} className="mt-1 space-y-0.5">
          {drawn.map((entry) => (
            <Entry key={entry.edge.id} entry={entry} {...rest} />
          ))}
          {isLong && (
            <li>
              <button
                type="button"
                onClick={() => setQuery(isOpen ? null : '')}
                className="rounded px-1 py-0.5 text-sm text-blue-300 hover:bg-gray-700/60"
              >
                {isOpen ? 'Show fewer' : `Show all ${entries.length}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

export function CallRelationships({ node, nodes }: CallRelationshipsProps) {
  const index = useEdgeIndex()
  const graph = useCanvasStore((state) => state.parseResult?.graph)
  const selectNode = useCanvasStore((state) => state.selectNode)
  const requestFlyToNode = useCanvasStore((state) => state.requestFlyToNode)
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const relations = useMemo(
    () =>
      index && graph ? callRelations(index, node, methodsByParent(graph).get(node.id) ?? []) : null,
    [index, graph, node]
  )

  if (!relations) {
    return (
      <div data-testid="call-relationships" className="text-sm text-gray-400">
        Calls unavailable
      </div>
    )
  }

  const open = (id: string) => {
    selectNode(id)
    requestFlyToNode(id)
  }
  const common = { nodeMap, showOwn: node.type === 'class', onOpen: open }

  const isFile = node.type === 'file'

  return (
    <div data-testid="call-relationships" className="space-y-3">
      {/* Keyed by node: another node starts with closed lists and empty fields */}
      <Section
        key={`calls-${node.id}`}
        title={isFile ? 'Top-level calls' : 'Calls'}
        entries={relations.calls}
        direction="calls"
        {...common}
      />
      {!isFile && (
        <Section
          key={`called-by-${node.id}`}
          title="Called by"
          entries={relations.calledBy}
          direction="calledBy"
          {...common}
        />
      )}
    </div>
  )
}
