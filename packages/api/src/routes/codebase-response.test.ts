import { describe, it, expect } from 'vitest'
import { toCodebaseResponse } from './codebase-response'
import type { Codebase } from '../types/codebase'

const base: Codebase = {
  id: 'cb-1',
  workspaceId: 'ws-1',
  source: '/repo',
  type: 'local',
  status: 'processing',
  importedAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('toCodebaseResponse', () => {
  it('returns the import progress of a codebase that is processing', () => {
    const progress = {
      percentage: 30,
      stage: 'parsing' as const,
      message: 'Parsing repository...',
      filesProcessed: 4,
      totalFiles: 10,
    }
    expect(toCodebaseResponse({ ...base, progress })).toMatchObject({
      codebaseId: 'cb-1',
      progress,
    })
  })

  it('leaves progress out when there is none', () => {
    expect(toCodebaseResponse(base)).not.toHaveProperty('progress')
  })

  it('leaves out optional fields that are not set', () => {
    const response = toCodebaseResponse(base)
    for (const key of ['branch', 'error', 'unparsedFileCount', 'repositoryId']) {
      expect(response).not.toHaveProperty(key)
    }
  })
})
