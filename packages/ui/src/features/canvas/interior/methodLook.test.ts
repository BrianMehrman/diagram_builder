import { describe, expect, it } from 'vitest'
import { VISIBILITY_HEX } from '../visibilityPalette'
import type { IVMNode } from '../../../shared/types'
import type { InsideMethod } from './insideMethods'
import { isConstructorMethod, methodColor } from './methodLook'

describe('isConstructorMethod', () => {
  it('is true for constructor and __init__', () => {
    expect(isConstructorMethod('constructor')).toBe(true)
    expect(isConstructorMethod('__init__')).toBe(true)
  })
  it('is false for other names', () => {
    expect(isConstructorMethod('run')).toBe(false)
    expect(isConstructorMethod('Constructor')).toBe(false)
    expect(isConstructorMethod('')).toBe(false)
  })
})

describe('methodColor', () => {
  const methodNode = (properties: Record<string, unknown>): IVMNode => ({
    id: 'C.m',
    type: 'method',
    lod: 5,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: 'm', path: 'a.ts', properties },
  })
  const entry = (name: string, properties?: Record<string, unknown>): InsideMethod => ({
    key: name,
    name,
    ...(properties !== undefined && { node: methodNode(properties) }),
  })

  it.each([
    ['public', VISIBILITY_HEX.public],
    ['protected', VISIBILITY_HEX.protected],
    ['private', VISIBILITY_HEX.private],
  ])('gives %s its palette colour', (visibility, hex) => {
    expect(methodColor(entry('run', { visibility }))).toBe(hex)
  })

  it('gives a constructor, in either language, the constructor colour', () => {
    expect(methodColor(entry('constructor', { visibility: 'private' }))).toBe(
      VISIBILITY_HEX.constructor
    )
    expect(methodColor(entry('__init__', { visibility: 'public' }))).toBe(
      VISIBILITY_HEX.constructor
    )
  })

  it('gives a static method the static colour, whatever its visibility', () => {
    expect(methodColor(entry('run', { visibility: 'private', isStatic: true }))).toBe(
      VISIBILITY_HEX.static
    )
  })

  it('shows a method without a visibility, or without a node, as public', () => {
    expect(methodColor(entry('run', {}))).toBe(VISIBILITY_HEX.public)
    expect(methodColor(entry('area'))).toBe(VISIBILITY_HEX.public)
  })

  it.each(['toString', '__proto__', 'hasOwnProperty', 'friend', 'unknown', ''])(
    'shows the visibility %j as public, never as a property of the object',
    (visibility) => {
      expect(methodColor(entry('run', { visibility }))).toBe(VISIBILITY_HEX.public)
    }
  )
})
