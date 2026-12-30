import { describe, expect, it } from 'vitest'
import { readNodeDetailProperties } from './node-detail-properties'

const stored = (properties: unknown): string => JSON.stringify({ label: 'x', properties })

describe('readNodeDetailProperties', () => {
  it('keeps the whitelisted method keys with the right types', () => {
    const text = stored({
      isStatic: true,
      isAsync: false,
      isGenerator: false,
      isConstructor: true,
      parameters: 2,
      returnType: 'ParseResult',
      visibility: 'private',
      secret: 'x',
    })
    expect(readNodeDetailProperties(text, 'method')).toEqual({
      isStatic: true,
      isAsync: false,
      isGenerator: false,
      isConstructor: true,
      parameters: 2,
      returnType: 'ParseResult',
    })
  })

  it('drops keys of the wrong type', () => {
    const text = stored({ isStatic: 'yes', parameters: '2', returnType: 7, isAsync: true })
    expect(readNodeDetailProperties(text, 'method')).toEqual({ isAsync: true })
  })

  it('drops a parameter count that is not a non-negative integer', () => {
    expect(readNodeDetailProperties(stored({ parameters: -1 }), 'method')).toBeUndefined()
    expect(readNodeDetailProperties(stored({ parameters: 1.5 }), 'method')).toBeUndefined()
    expect(readNodeDetailProperties(stored({ parameters: null }), 'method')).toBeUndefined()
  })

  it('reads function keys only', () => {
    const text = stored({ parameters: 1, isAsync: true, isGenerator: false, isStatic: true })
    expect(readNodeDetailProperties(text, 'function')).toEqual({
      parameters: 1,
      isAsync: true,
      isGenerator: false,
    })
  })

  it('reads file metrics (six numbers) and parseError', () => {
    const metrics = {
      loc: 10,
      classCount: 1,
      functionCount: 2,
      averageComplexity: 1.5,
      maxComplexity: 3,
      maxNestingDepth: 2,
    }
    expect(
      readNodeDetailProperties(stored({ metrics, parseError: 'boom', extra: 1 }), 'file')
    ).toEqual({ metrics, parseError: 'boom' })
  })

  it('drops metrics that are not six numbers, and keeps only the six', () => {
    expect(
      readNodeDetailProperties(stored({ metrics: { loc: 1 }, parseError: 5 }), 'file')
    ).toBeUndefined()
    const withExtra = {
      loc: 1,
      classCount: 0,
      functionCount: 0,
      averageComplexity: 1,
      maxComplexity: 1,
      maxNestingDepth: 0,
      big: 'x'.repeat(100),
    }
    const out = readNodeDetailProperties(stored({ metrics: withExtra }), 'file')
    expect(out?.metrics).not.toHaveProperty('big')
  })

  it('gives nothing for other node types', () => {
    expect(readNodeDetailProperties(stored({ parameters: 1 }), 'class')).toBeUndefined()
  })

  it('gives nothing for broken JSON, null, non-text, and shapes without properties', () => {
    expect(readNodeDetailProperties('{"properties": {', 'method')).toBeUndefined()
    expect(readNodeDetailProperties('null', 'method')).toBeUndefined()
    expect(readNodeDetailProperties(null, 'method')).toBeUndefined()
    expect(readNodeDetailProperties(42, 'method')).toBeUndefined()
    expect(readNodeDetailProperties('', 'method')).toBeUndefined()
    expect(readNodeDetailProperties('{"properties": null}', 'method')).toBeUndefined()
    expect(readNodeDetailProperties('{"properties": []}', 'method')).toBeUndefined()
    expect(readNodeDetailProperties('{}', 'method')).toBeUndefined()
  })

  it('ignores inherited keys and a polluting __proto__ entry', () => {
    const text = '{"properties": {"__proto__": {"isAsync": true}, "isStatic": true}}'
    const out = readNodeDetailProperties(text, 'method')
    expect(out).toEqual({ isStatic: true })
    expect(({} as Record<string, unknown>).isAsync).toBeUndefined()
  })
})
