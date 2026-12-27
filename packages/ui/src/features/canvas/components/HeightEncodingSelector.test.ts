/**
 * HeightEncodingSelector Tests
 *
 * Tests the store integration for the height encoding selector.
 * The component reads/writes citySettings.heightEncoding from the canvas store.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore } from '../store'
import type { HeightEncoding } from '../store'

describe('HeightEncodingSelector store integration', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('has default heightEncoding of methodCount', () => {
    expect(useCanvasStore.getState().citySettings.heightEncoding).toBe('methodCount')
  })

  it('updates heightEncoding via setHeightEncoding', () => {
    useCanvasStore.getState().setHeightEncoding('loc')
    expect(useCanvasStore.getState().citySettings.heightEncoding).toBe('loc')
  })

  it('accepts all valid encoding values', () => {
    const encodings: HeightEncoding[] = [
      'methodCount',
      'dependencies',
      'loc',
      'complexity',
      'churn',
    ]
    for (const encoding of encodings) {
      useCanvasStore.getState().setHeightEncoding(encoding)
      expect(useCanvasStore.getState().citySettings.heightEncoding).toBe(encoding)
    }
  })

  it('resets heightEncoding to methodCount on reset()', () => {
    useCanvasStore.getState().setHeightEncoding('complexity')
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().citySettings.heightEncoding).toBe('methodCount')
  })
})
