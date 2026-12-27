import type { Codebase } from '../types/codebase'

/**
 * The JSON a codebase route returns. One function builds it for every route, so a field
 * added to the response reaches the create, list and single-codebase routes together.
 */
export function toCodebaseResponse(codebase: Codebase) {
  return {
    codebaseId: codebase.id,
    workspaceId: codebase.workspaceId,
    source: codebase.source,
    type: codebase.type,
    ...(codebase.branch && { branch: codebase.branch }),
    status: codebase.status,
    importedAt: codebase.importedAt,
    ...(codebase.error && { error: codebase.error }),
    ...(codebase.unparsedFileCount && { unparsedFileCount: codebase.unparsedFileCount }),
    ...(codebase.repositoryId && { repositoryId: codebase.repositoryId }),
    ...(codebase.progress && { progress: codebase.progress }),
  }
}
