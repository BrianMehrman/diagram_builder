/**
 * CodebaseList Component
 *
 * Displays list of codebases in a workspace with management actions
 */

import { useEffect, useRef, useState } from 'react'
import { codebases } from '../../shared/api/endpoints'
import { CodebaseListItem } from './CodebaseListItem'
import { useToastStore } from '../feedback/toastStore'
import type { Codebase as ApiCodebase, ImportProgress } from '../../shared/types/api'

/** Extended codebase type for UI display */
export interface Codebase {
  codebaseId: string
  workspaceId: string
  status: 'none' | 'pending' | 'processing' | 'completed' | 'failed'
  source: string
  repositoryId: string | null
  createdAt: Date
  fileCount?: number | null
  nodeCount?: number | null
  errorMessage?: string | null
  unparsedFileCount?: number
  progress?: ImportProgress | null
}

export interface CodebaseListProps {
  workspaceId: string
  selectedId?: string | undefined
  onCodebaseSelected?: (codebaseId: string) => void
  refreshTrigger?: number | undefined // Optional timestamp to force refresh
}

/** Transform API codebase to UI codebase */
function transformCodebase(apiCodebase: ApiCodebase): Codebase {
  return {
    codebaseId: apiCodebase.codebaseId,
    workspaceId: apiCodebase.workspaceId,
    status: apiCodebase.status,
    source: apiCodebase.source,
    repositoryId: apiCodebase.repositoryId ?? null,
    createdAt: new Date(apiCodebase.importedAt),
    errorMessage: apiCodebase.error ?? null,
    unparsedFileCount: apiCodebase.unparsedFileCount ?? 0,
    progress: apiCodebase.progress ?? null,
    fileCount: apiCodebase.fileCount ?? null,
    nodeCount: apiCodebase.nodeCount ?? null,
  }
}

export function CodebaseList({
  workspaceId,
  selectedId,
  onCodebaseSelected,
  refreshTrigger,
}: CodebaseListProps) {
  const [codebaseList, setCodebaseList] = useState<Codebase[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const showError = useToastStore((state) => state.showError)
  const showSuccess = useToastStore((state) => state.showSuccess)

  /**
   * Fetch the list. A refresh keeps the list on screen: the spinner and the error view replace
   * it only on the first load, so the progress bar of a running import does not flash away.
   */
  // Answers belong to the workspace they were asked for: a switch makes older ones stale
  const workspaceRef = useRef(workspaceId)
  workspaceRef.current = workspaceId

  const loadCodebases = async ({ refresh = false } = {}) => {
    const asked = workspaceId
    const stale = () => asked !== workspaceRef.current
    try {
      if (!refresh) {
        setLoading(true)
        setError(null)
      }
      const response = await codebases.list(workspaceId)
      if (stale()) return
      const transformed = (response.codebases || []).map(transformCodebase)
      setCodebaseList(transformed)
      setError(null)
    } catch (err) {
      if (stale()) return
      if (!refresh) setError('Failed to load codebases')
      console.error('Failed to load codebases:', err)
    } finally {
      if (!refresh && !stale()) setLoading(false)
    }
  }

  // The old workspace's list must not stay on screen, or keep the poll below alive
  useEffect(() => {
    setCodebaseList([])
  }, [workspaceId])

  useEffect(() => {
    void loadCodebases()
  }, [workspaceId, refreshTrigger])

  // Poll for progress updates when any codebase is processing
  useEffect(() => {
    const hasProcessing = codebaseList.some(
      (c) => c.status === 'processing' || c.status === 'pending'
    )
    if (!hasProcessing) return

    const pollInterval = setInterval(() => {
      void loadCodebases({ refresh: true })
    }, 2000) // Poll every 2 seconds

    return () => clearInterval(pollInterval)
  }, [codebaseList])

  const handleDelete = async (codebaseId: string) => {
    const confirmed = window.confirm('Delete this codebase? This action cannot be undone.')

    if (!confirmed) return

    try {
      await codebases.delete(workspaceId, codebaseId)
      showSuccess('Codebase Deleted', 'The codebase has been removed.')
      await loadCodebases() // Refresh list
    } catch (err) {
      console.error('Failed to delete codebase:', err)
      const errorMessage = err instanceof Error ? err.message : 'Unknown error'
      showError('Delete Failed', `Failed to delete codebase. ${errorMessage}. Please try again.`)
    }
  }

  const handleRetry = async (codebaseId: string) => {
    try {
      await codebases.retry(workspaceId, codebaseId)
      showSuccess('Retry Started', 'The import has been restarted.')
      await loadCodebases() // Refresh list
    } catch (err) {
      console.error('Failed to retry codebase:', err)
      const errorMessage = err instanceof Error ? err.message : 'Unknown error'
      showError('Retry Failed', `Failed to retry import. ${errorMessage}. Please try again.`)
    }
  }

  const handleSelect = (codebaseId: string) => {
    if (onCodebaseSelected) {
      onCodebaseSelected(codebaseId)
    }
  }

  if (loading) {
    return (
      <div className="text-center py-8">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-400"></div>
        <p className="mt-2 text-sm text-gray-400">Loading codebases...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-red-400">{error}</p>
        <button
          onClick={() => {
            void loadCodebases()
          }}
          className="mt-2 text-xs text-blue-400 hover:text-blue-300"
        >
          Try again
        </button>
      </div>
    )
  }

  if (codebaseList.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-sm text-gray-400">No codebases imported yet</p>
        <p className="mt-1 text-xs text-gray-500">Use the Import button to get started</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {codebaseList.map((codebase) => (
        <CodebaseListItem
          key={codebase.codebaseId}
          codebase={codebase}
          selected={codebase.codebaseId === selectedId}
          onSelect={() => handleSelect(codebase.codebaseId)}
          onDelete={() => {
            void handleDelete(codebase.codebaseId)
          }}
          onRetry={() => {
            void handleRetry(codebase.codebaseId)
          }}
        />
      ))}
    </div>
  )
}
