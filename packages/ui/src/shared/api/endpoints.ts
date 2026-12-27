/**
 * API Endpoints
 *
 * Type-safe wrappers for all backend API endpoints
 */

import { apiClient } from './client'
import type {
  ParseRequest,
  ParseResponse,
  GraphQueryRequest,
  GraphQueryResponse,
  CreateViewpointRequest,
  UpdateViewpointRequest,
  ExportRequest,
  ExportResponse,
  CreateWorkspaceRequest,
  UpdateWorkspaceRequest,
  Codebase,
  CreateCodebaseRequest,
  CodebasesListResponse,
} from '../types/api'
import type { ParseResult, IVMGraph, SemanticTier } from '@diagram-builder/core'
import type { Viewpoint, Workspace } from '../types'
import type { Placement } from '../../features/canvas/layout/placementMemory'

/**
 * Authentication endpoints
 */
export const auth = {
  login: (credentials: { email: string; password: string }) =>
    apiClient.post<{ token: string; expiresIn: number; user: { userId: string; email: string } }>(
      '/api/auth/login',
      credentials
    ),

  register: (userData: { username: string; password: string; email: string }) =>
    apiClient.post<{ token: string }>('/api/auth/register', userData),

  logout: () => apiClient.post('/api/auth/logout'),
}

/**
 * Parsing endpoints
 */
export const parsing = {
  parse: (request: ParseRequest) => apiClient.post<ParseResponse>('/api/parse', request),

  getParseStatus: (jobId: string) =>
    apiClient.get<{ status: string; progress: number }>(`/api/parse/${jobId}/status`),
}

/**
 * IVMGraph query endpoints
 */
export const graph = {
  getFullGraph: (repoId: string) => apiClient.get<IVMGraph>(`/api/graph/${repoId}`),

  getParseResult: (repoId: string) =>
    apiClient.get<ParseResult>(`/api/graph/${repoId}/parse-result`),

  getTier: (repoId: string, tier: SemanticTier) =>
    apiClient.get<IVMGraph>(`/api/graph/${repoId}/tier/${tier}`),

  /** Where the files stand in the city: of this repository, and of the import before it */
  getPlacement: (repoId: string) =>
    apiClient.get<{ own: unknown; previous: unknown }>(`/api/graph/${repoId}/placement`),

  /** Answers with the stored placement: the first one saved is kept */
  savePlacement: (repoId: string, placement: Placement) =>
    apiClient.put<{ own: unknown }>(`/api/graph/${repoId}/placement`, placement),

  query: (request: GraphQueryRequest) =>
    apiClient.post<GraphQueryResponse>('/api/graph/query', request),

  getNode: (nodeId: string) => apiClient.get<unknown>(`/api/graph/nodes/${nodeId}`),

  getNodeDependencies: (nodeId: string) =>
    apiClient.get<unknown[]>(`/api/graph/nodes/${nodeId}/dependencies`),

  getNodeDependents: (nodeId: string) =>
    apiClient.get<unknown[]>(`/api/graph/nodes/${nodeId}/dependents`),
}

/**
 * Viewpoint endpoints
 */
export const viewpoints = {
  list: () => apiClient.get<Viewpoint[]>('/api/viewpoints'),

  get: (id: string) => apiClient.get<Viewpoint>(`/api/viewpoints/${id}`),

  create: (request: CreateViewpointRequest) =>
    apiClient.post<Viewpoint>('/api/viewpoints', request),

  update: (id: string, request: UpdateViewpointRequest) =>
    apiClient.put<Viewpoint>(`/api/viewpoints/${id}`, request),

  delete: (id: string) => apiClient.delete(`/api/viewpoints/${id}`),
}

/**
 * Export endpoints
 */
export const exports = {
  export: (request: ExportRequest) => apiClient.post<ExportResponse>('/api/export', request),

  download: (exportId: string) => apiClient.get<Blob>(`/api/export/${exportId}/download`),
}

/**
 * Workspace endpoints
 */
export const workspaces = {
  list: async () => {
    const response = await apiClient.get<{ count: number; workspaces: Workspace[] }>(
      '/api/workspaces'
    )
    return response.workspaces
  },

  get: (id: string) => apiClient.get<Workspace>(`/api/workspaces/${id}`),

  create: (request: CreateWorkspaceRequest) =>
    apiClient.post<Workspace>('/api/workspaces', request),

  update: (id: string, request: UpdateWorkspaceRequest) =>
    apiClient.put<Workspace>(`/api/workspaces/${id}`, request),

  delete: (id: string) => apiClient.delete(`/api/workspaces/${id}`),
}

/**
 * Codebase endpoints
 */
export const codebases = {
  list: (workspaceId: string) =>
    apiClient.get<CodebasesListResponse>(`/api/workspaces/${workspaceId}/codebases`),

  get: (workspaceId: string, codebaseId: string) =>
    apiClient.get<Codebase>(`/api/workspaces/${workspaceId}/codebases/${codebaseId}`),

  create: (workspaceId: string, request: CreateCodebaseRequest) =>
    apiClient.post<Codebase>(`/api/workspaces/${workspaceId}/codebases`, request),

  delete: (workspaceId: string, codebaseId: string) =>
    apiClient.delete(`/api/workspaces/${workspaceId}/codebases/${codebaseId}`),

  retry: (workspaceId: string, codebaseId: string) =>
    apiClient.patch<{ success: boolean; status: string }>(
      `/api/workspaces/${workspaceId}/codebases/${codebaseId}/retry`
    ),
}
