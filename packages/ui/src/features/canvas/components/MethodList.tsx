/**
 * MethodList
 *
 * The methods of a class or interface for the detail panel. The entries and the dot colours are
 * the ones the rooms (architect) and leaf clusters (garden) use, so a dot matches its room.
 */

import { useId } from 'react'
import { methodsByParent } from '../interior/methodIndex'
import { insideMethods } from '../interior/insideMethods'
import { isConstructorMethod, methodColor } from '../interior/methodLook'
import type { InsideMethod } from '../interior/insideMethods'
import type { IVMGraph, IVMNode } from '../../../shared/types'

interface MethodListProps {
  structure: IVMNode
  graph: IVMGraph
}

/** Entries that fit without a scrollbar */
const VISIBLE_ENTRIES = 6

const TAG_CLASS = 'text-[10px] bg-gray-700/70 text-gray-300 px-1.5 py-0.5 rounded'

function detailsOf({ name, node }: InsideMethod) {
  const properties = node?.metadata.properties
  const parameters = properties?.parameters
  const returnType = properties?.returnType
  return {
    visibility: typeof properties?.visibility === 'string' ? properties.visibility : 'public',
    parameters: typeof parameters === 'number' && parameters > 0 ? parameters : 0,
    returnType: typeof returnType === 'string' && returnType !== '' ? returnType : undefined,
    tags: [
      isConstructorMethod(name) ? 'ctor' : undefined,
      properties?.isStatic === true ? 'static' : undefined,
      properties?.isAsync === true ? 'async' : undefined,
      properties?.isGenerator === true ? 'gen' : undefined,
    ].filter((tag): tag is string => tag !== undefined),
  }
}

export function MethodList({ structure, graph }: MethodListProps) {
  const entries = insideMethods(structure, methodsByParent(graph).get(structure.id) ?? [])
  const headingId = useId()
  const heading = `Methods (${entries.length})`

  return (
    <div data-testid="method-list">
      <div id={headingId} className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
        {heading}
      </div>
      {entries.length === 0 ? (
        <div className="text-sm text-gray-400 mt-1">No methods</div>
      ) : (
        <ul
          aria-labelledby={headingId}
          className={`mt-1 space-y-1 ${entries.length > VISIBLE_ENTRIES ? 'max-h-48 overflow-y-auto' : ''}`}
        >
          {entries.map((entry) => {
            if (!entry.node) {
              return (
                <li key={entry.key} className="text-sm text-gray-200 font-mono break-all">
                  {entry.name}
                </li>
              )
            }
            const { visibility, parameters, returnType, tags } = detailsOf(entry)
            return (
              <li key={entry.key} className="flex flex-wrap items-center gap-1.5 text-sm">
                <span
                  data-testid="method-dot"
                  aria-hidden="true"
                  title={visibility}
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: methodColor(entry) }}
                />
                <span className="sr-only">{visibility}</span>
                <span className="text-gray-200 font-mono break-all">{entry.name}</span>
                {tags.map((tag) => (
                  <span key={tag} className={TAG_CLASS}>
                    {tag}
                  </span>
                ))}
                {parameters > 0 && (
                  <span className="text-gray-400">
                    ({parameters} {parameters === 1 ? 'param' : 'params'})
                  </span>
                )}
                {returnType && <span className="text-gray-400 break-all">→ {returnType}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
