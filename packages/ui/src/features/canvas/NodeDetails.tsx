/**
 * NodeDetails Component
 *
 * Displays details of the selected node with dark theme matching the HUD.
 */

import { useCanvasStore } from './store'
import { FileMetrics } from './components/FileMetrics'
import { MethodList } from './components/MethodList'
import { MethodSignature } from './components/MethodSignature'
import type { IVMNode } from '../../shared/types'

interface NodeDetailsProps {
  nodes: IVMNode[]
  className?: string
}

/**
 * Get node type icon
 */
function getNodeIcon(type: IVMNode['type']): string {
  switch (type) {
    case 'file':
      return '📄'
    case 'class':
      return '🏛️'
    case 'function':
      return '⚡'
    case 'method':
      return '🔧'
    case 'variable':
      return '📦'
    case 'interface':
      return '🔗'
    case 'enum':
      return '📋'
    case 'namespace':
      return '🏗️'
    default:
      return '❓'
  }
}

/** The method list replaces these entries, so the raw dump leaves them out */
const LISTED_PROPERTIES = ['methods', 'methodCount']

/** The signature of a method shows these, so the raw dump leaves them out */
const SIGNATURE_PROPERTIES = [
  'visibility',
  'isStatic',
  'isAsync',
  'isGenerator',
  'isConstructor',
  'parameters',
  'returnType',
]

interface Shown {
  /** Direct keys of the metadata */
  metadata?: string[]
  /** Keys of `metadata.properties` */
  properties?: string[]
}

/** What the panel shows in its own place, per node type: the raw dump leaves it out */
const SHOWN_ELSEWHERE: Partial<Record<IVMNode['type'], Shown>> = {
  class: { properties: LISTED_PROPERTIES },
  interface: { properties: LISTED_PROPERTIES },
  method: { properties: SIGNATURE_PROPERTIES },
  file: { metadata: ['loc', 'complexity', 'path'], properties: ['metrics', 'parseError'] },
}

function dumpOf(node: IVMNode): Record<string, unknown> {
  const shown = SHOWN_ELSEWHERE[node.type]
  if (!shown) return { ...node.metadata }
  const { properties, ...direct } = node.metadata
  const rest = Object.fromEntries(
    Object.entries(direct).filter(([key]) => !shown.metadata?.includes(key))
  )
  if (!properties) return rest
  const kept = Object.fromEntries(
    Object.entries(properties).filter(([key]) => !shown.properties?.includes(key))
  )
  return Object.keys(kept).length > 0 ? { ...rest, properties: kept } : rest
}

/**
 * NodeDetails component
 */
export function NodeDetails({ nodes, className = '' }: NodeDetailsProps) {
  const selectedNodeId = useCanvasStore((state) => state.selectedNodeId)
  const selectNode = useCanvasStore((state) => state.selectNode)
  const requestFlyToNode = useCanvasStore((state) => state.requestFlyToNode)
  const layoutPositions = useCanvasStore((state) => state.layoutPositions)
  const graph = useCanvasStore((state) => state.parseResult?.graph)

  const selectedNode = nodes.find((n) => n.id === selectedNodeId)

  if (!selectedNode) {
    return null
  }

  const isMethod = selectedNode.type === 'method'
  const parent = isMethod ? nodes.find((n) => n.id === selectedNode.parentId) : undefined

  const handleClose = () => {
    selectNode(null)
  }

  // Prefer layout positions over graph node positions
  const layoutPos = selectedNodeId ? layoutPositions.get(selectedNodeId) : undefined
  const displayPos = layoutPos ?? selectedNode.position

  return (
    <div
      className={`rounded-lg shadow-xl p-4 w-full min-h-0 overflow-y-auto text-white backdrop-blur-md ${className}`}
      style={{ backgroundColor: 'rgba(26, 31, 46, 0.95)' }}
      data-testid="node-details"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl">{getNodeIcon(selectedNode.type)}</span>
          <h3 className="text-lg font-bold text-white min-w-0 break-words">
            {selectedNode.metadata.label}
          </h3>
        </div>
        <button
          onClick={handleClose}
          className="text-gray-400 hover:text-gray-200 transition-colors"
          aria-label="Close"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Type</div>
          <div className="text-sm text-gray-200 capitalize mt-1">
            {selectedNode.type.replace('_', ' ')}
          </div>
        </div>

        {isMethod && (
          <MethodSignature
            method={selectedNode}
            parent={parent}
            onNavigateToParent={() => {
              if (!parent) return
              selectNode(parent.id)
              requestFlyToNode(parent.id)
            }}
          />
        )}

        {selectedNode.type === 'file' && <FileMetrics node={selectedNode} />}

        {/* Ahead of the ID and the rest, so that it shows without scrolling */}
        {graph && (selectedNode.type === 'class' || selectedNode.type === 'interface') && (
          <MethodList structure={selectedNode} graph={graph} />
        )}

        <div>
          <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">ID</div>
          <div className="text-sm text-gray-200 font-mono mt-1 break-all">{selectedNode.id}</div>
        </div>

        <div>
          <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
            LOD Level
          </div>
          <div className="text-sm text-gray-200 mt-1">{selectedNode.lod}</div>
        </div>

        {displayPos && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Position
            </div>
            <div className="text-sm text-gray-200 font-mono mt-1">
              x: {displayPos.x.toFixed(2)}, y: {displayPos.y.toFixed(2)}, z:{' '}
              {displayPos.z.toFixed(2)}
            </div>
          </div>
        )}

        {(selectedNode.metadata.properties?.depth as number | undefined) !== undefined && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Depth</div>
            <div className="text-sm text-gray-200 mt-1">
              {selectedNode.metadata.properties?.depth as number | undefined}
            </div>
          </div>
        )}

        {selectedNode.parentId && !isMethod && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Parent
            </div>
            <div className="text-sm text-gray-200 font-mono mt-1 break-all">
              {selectedNode.parentId}
            </div>
          </div>
        )}

        {!isMethod && (selectedNode.metadata.properties?.visibility as string | undefined) && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Visibility
            </div>
            <div className="text-sm text-gray-200 capitalize mt-1">
              {selectedNode.metadata.properties?.visibility as string | undefined}
            </div>
          </div>
        )}

        {/* Boolean flags */}
        {((selectedNode.metadata.properties?.isExternal as boolean | undefined) ||
          (selectedNode.metadata.properties?.isDeprecated as boolean | undefined) ||
          (selectedNode.metadata.properties?.isExported as boolean | undefined)) && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Flags</div>
            <div className="flex flex-wrap gap-1 mt-1">
              {(selectedNode.metadata.properties?.isExternal as boolean | undefined) && (
                <span className="text-[10px] bg-blue-900/60 text-blue-300 px-1.5 py-0.5 rounded">
                  external
                </span>
              )}
              {(selectedNode.metadata.properties?.isDeprecated as boolean | undefined) && (
                <span className="text-[10px] bg-yellow-900/60 text-yellow-300 px-1.5 py-0.5 rounded">
                  deprecated
                </span>
              )}
              {(selectedNode.metadata.properties?.isExported as boolean | undefined) && (
                <span className="text-[10px] bg-green-900/60 text-green-300 px-1.5 py-0.5 rounded">
                  exported
                </span>
              )}
            </div>
          </div>
        )}

        {selectedNode.metadata && Object.keys(selectedNode.metadata).length > 0 && (
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Metadata
            </div>
            <div className="text-sm text-gray-200 mt-1 space-y-1">
              {Object.entries(dumpOf(selectedNode)).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3">
                  <span className="text-gray-400 shrink-0">{key}:</span>
                  <span className="font-medium min-w-0 break-all text-right">
                    {value !== null && typeof value === 'object'
                      ? JSON.stringify(value)
                      : typeof value === 'string'
                        ? value
                        : typeof value === 'number' || typeof value === 'boolean'
                          ? String(value)
                          : JSON.stringify(value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-gray-600">
        <button
          onClick={handleClose}
          className="w-full px-4 py-2 text-sm font-medium text-gray-300 bg-gray-700/60 hover:bg-gray-600/60 rounded transition-colors"
        >
          Deselect Node
        </button>
      </div>
    </div>
  )
}
