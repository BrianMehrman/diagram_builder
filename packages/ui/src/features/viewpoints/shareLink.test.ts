import { describe, it, expect } from 'vitest'
import { encodeViewpointParam, decodeViewpointParam, MAX_VIEWPOINT_PARAM_LENGTH } from './shareLink'
import { DEFAULT_FILTER } from '../canvas/edgeFilter'
import type { Viewpoint } from '../../shared/types'

const viewpoint: Viewpoint = {
  id: 'viewpoint-1',
  name: 'Main Architecture',
  description: 'Overview',
  cameraPosition: { x: 1.5, y: 20, z: -30 },
  cameraTarget: { x: 0, y: 0, z: 0 },
  filters: { lodLevel: 3, nodeTypes: ['class'], edgeTypes: ['calls'] },
  annotations: [{ nodeId: 'n1', text: 'note' }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const edges = { ...DEFAULT_FILTER, path: 'packages/é', hideTests: true }

/** The format 12.5-17 found in the wild: btoa of the whole viewpoint as JSON */
const oldFormat = (value: unknown) => btoa(JSON.stringify(value))

/** What the app receives: the query string decoded once by URLSearchParams */
const asReceived = (param: string) => new URLSearchParams(`viewpoint=${param}`).get('viewpoint')!

const decodeOk = (raw: string) => {
  const result = decodeViewpointParam(raw)
  if (!result.ok) throw new Error(`expected a valid link: ${result.error}`)
  return result.viewpoint
}

describe('viewpoint share links', () => {
  it('round-trips a viewpoint', () => {
    const shared = decodeOk(asReceived(encodeViewpointParam(viewpoint)))
    expect(shared).toEqual({
      name: 'Main Architecture',
      description: 'Overview',
      cameraPosition: { x: 1.5, y: 20, z: -30 },
      cameraTarget: { x: 0, y: 0, z: 0 },
      filters: { lodLevel: 3, nodeTypes: ['class'], edgeTypes: ['calls'] },
    })
  })

  it('opens a viewpoint saved close to a building, at level 5', () => {
    const near = { ...viewpoint, filters: { lodLevel: 5 } }
    expect(decodeOk(asReceived(encodeViewpointParam(near))).filters).toEqual({ lodLevel: 5 })
  })

  it('carries the edge filter', () => {
    const shared = decodeOk(asReceived(encodeViewpointParam({ ...viewpoint, filters: { edges } })))
    expect(shared.filters).toEqual({ edges })
  })

  it('writes a value that needs no escaping in a URL', () => {
    const param = encodeViewpointParam({ ...viewpoint, name: '???>>>~~~' })
    expect(param).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('handles names with non-Latin characters and emoji', () => {
    for (const name of ['日本語のビュー', 'Привет', '🏙️ city', 'café']) {
      const shared = decodeOk(asReceived(encodeViewpointParam({ ...viewpoint, name })))
      expect(shared.name).toBe(name)
    }
  })

  it('opens links copied in the old format', () => {
    const old = oldFormat(viewpoint)
    expect(decodeOk(old).cameraPosition).toEqual(viewpoint.cameraPosition)
    // A "+" in an old link turns into a space when the query string is read
    const withPlus = oldFormat({ ...viewpoint, name: '>>>???>>>' })
    expect(withPlus).toContain('+')
    expect(decodeOk(asReceived(withPlus)).name).toBe('>>>???>>>')
  })

  it('leaves out fields it does not use', () => {
    const shared = decodeOk(asReceived(oldFormat({ ...viewpoint, extra: 'x', shareToken: 't' })))
    expect(shared).not.toHaveProperty('extra')
    expect(shared).not.toHaveProperty('annotations')
    expect(shared).not.toHaveProperty('id')
  })

  it('accepts a link without filters or description', () => {
    const bare = { ...viewpoint, filters: undefined, description: undefined }
    const shared = decodeOk(asReceived(oldFormat(bare)))
    expect(shared).not.toHaveProperty('filters')
    expect(shared).not.toHaveProperty('description')
  })

  describe('damaged links', () => {
    const rejects = (raw: string) => {
      const result = decodeViewpointParam(raw)
      expect(result.ok).toBe(false)
    }
    const withChange = (change: Record<string, unknown>) => oldFormat({ ...viewpoint, ...change })

    it('rejects text that is not base64', () => rejects('%%% not base64 %%%'))
    it('rejects base64 that is not JSON', () => rejects(btoa('hello')))
    it('rejects an empty value', () => rejects(''))
    it('rejects JSON that is not an object', () => {
      rejects(oldFormat(null))
      rejects(oldFormat([1, 2]))
      rejects(oldFormat('text'))
    })
    it('rejects a missing or empty name', () => {
      rejects(withChange({ name: undefined }))
      rejects(withChange({ name: '' }))
      rejects(withChange({ name: 5 }))
    })
    it('rejects a missing camera', () => {
      rejects(withChange({ cameraPosition: undefined }))
      rejects(withChange({ cameraTarget: null }))
    })
    it('rejects camera numbers that are not finite', () => {
      rejects(withChange({ cameraPosition: { x: 1, y: 2, z: '3' } }))
      // JSON turns Infinity and NaN into null
      rejects(withChange({ cameraPosition: { x: Infinity, y: 2, z: 3 } }))
      rejects(withChange({ cameraTarget: { x: NaN, y: 2, z: 3 } }))
    })
    it('rejects camera numbers outside a sane range', () => {
      rejects(withChange({ cameraPosition: { x: 1e12, y: 0, z: 0 } }))
      rejects(withChange({ cameraTarget: { x: 0, y: -1e12, z: 0 } }))
    })
    it('rejects a bad level of detail', () => {
      for (const lodLevel of [0, 6, 2.5, '3', null]) {
        rejects(withChange({ filters: { lodLevel } }))
      }
    })
    it('rejects a bad edge filter', () => {
      rejects(withChange({ filters: { edges: 'calls' } }))
      rejects(withChange({ filters: { edges: { ...edges, direction: 'up' } } }))
      rejects(withChange({ filters: { edges: { ...edges, path: 'a'.repeat(201) } } }))
    })
    it('rejects bad filter lists', () => {
      rejects(withChange({ filters: { nodeTypes: 'class' } }))
      rejects(withChange({ filters: { nodeTypes: [1] } }))
      rejects(withChange({ filters: { edgeTypes: Array(500).fill('calls') } }))
      rejects(withChange({ filters: 'all' }))
    })
    it('rejects a very long name or description', () => {
      rejects(withChange({ name: 'a'.repeat(500) }))
      rejects(withChange({ description: 'a'.repeat(5000) }))
    })
    it('rejects a value over the size limit without decoding it', () => {
      rejects('A'.repeat(MAX_VIEWPOINT_PARAM_LENGTH + 1))
    })
    it('rejects invalid UTF-8 inside the base64', () => {
      rejects(btoa(String.fromCharCode(0xff, 0xfe, 0xfd)))
    })
  })
})
