/**
 * ConnectionResults
 *
 * The connections found in the search window: source, type and target of each.
 */

import { getNodeIcon } from '../canvas/components/nodeIcon'
import type { ConnectionMatch } from './connectionSearch'
import type { IVMNode } from '../../shared/types'

interface ConnectionResultsProps {
  matches: ConnectionMatch[]
  /** All connections that match, also those not listed */
  total: number
  selectedIndex: number
  onSelect: (match: ConnectionMatch) => void
}

function End({ node }: { node: IVMNode }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={node.metadata.label}>
      <span aria-hidden="true" className="flex-shrink-0">
        {getNodeIcon(node.type)}
      </span>
      <span className="truncate font-medium text-gray-900 dark:text-white">
        {node.metadata.label}
      </span>
    </span>
  )
}

export function ConnectionResults({
  matches,
  total,
  selectedIndex,
  onSelect,
}: ConnectionResultsProps) {
  return (
    <>
      <div
        id="search-results"
        role="listbox"
        aria-label={`${total} connections found`}
        className="max-h-96 overflow-y-auto"
      >
        {matches.map((match, index) => (
          <div
            key={match.edge.id}
            id={`search-result-${index}`}
            role="option"
            aria-selected={index === selectedIndex}
            tabIndex={-1}
            onClick={() => onSelect(match)}
            className={`flex items-center gap-2 px-4 py-3 cursor-pointer transition-colors ${
              index === selectedIndex
                ? 'bg-blue-50 dark:bg-blue-900/30 border-l-4 border-blue-500'
                : 'hover:bg-gray-50 dark:hover:bg-gray-800 border-l-4 border-transparent'
            }`}
          >
            <End node={match.source} />
            <span className="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">
              {match.edge.type.replace('_', ' ')}
            </span>
            <End node={match.target} />
            {match.edge.metadata.properties?.uncertain === true && (
              <>
                <span aria-hidden="true" className="flex-shrink-0 text-yellow-500">
                  ?
                </span>
                <span className="sr-only">, matched by name only</span>
              </>
            )}
          </div>
        ))}
      </div>
      {total > matches.length && (
        <div className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400">
          {`${matches.length} of ${total}`}
        </div>
      )}
    </>
  )
}
