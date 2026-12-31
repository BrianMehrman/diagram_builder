import { describe, expect, it } from 'vitest'
import { edgeKind, passesEdgeFilter, type EdgeFilter, type EdgeKind } from './edgeFilter'
import type { IVMEdge } from '../../shared/types'

const ALL: EdgeFilter = { kinds: { calls: true, imports: true, inheritance: true } }
const without = (kind: EdgeKind): EdgeFilter => ({ kinds: { ...ALL.kinds, [kind]: false } })

describe.each<[IVMEdge['type'], EdgeKind]>([
  ['calls', 'calls'],
  ['imports', 'imports'],
  ['depends_on', 'imports'],
  ['extends', 'inheritance'],
  ['implements', 'inheritance'],
  ['inherits', 'inheritance'],
])('an edge of type %s', (type, kind) => {
  it(`is of the kind ${kind}`, () => {
    expect(edgeKind(type)).toBe(kind)
  })

  it('passes while its kind is on, and not when it is off', () => {
    expect(passesEdgeFilter({ type }, ALL)).toBe(true)
    expect(passesEdgeFilter({ type }, without(kind))).toBe(false)
  })
})

describe('an edge of none of the kinds', () => {
  it('passes, also with every kind off', () => {
    const none: EdgeFilter = { kinds: { calls: false, imports: false, inheritance: false } }
    expect(edgeKind('contains')).toBeNull()
    expect(passesEdgeFilter({ type: 'contains' }, none)).toBe(true)
  })
})
