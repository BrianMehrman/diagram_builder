import { describe, it, expect, vi, afterEach } from 'vitest'
import { createBuildingElement, createBuildingElementAtOrigin } from './BuildingFactory'
import { renderSign } from '../components/signs'
import type { SignType } from '../components/signs/signUtils'
import type { IVMGraph, IVMNode } from '../../../shared/types'

const position = { x: 0, y: 0, z: 0 }
const graph = { nodes: [], edges: [] } as unknown as IVMGraph

const nodeOf = (type: IVMNode['type']): IVMNode => ({
  id: `${type}-1`,
  type,
  metadata: { label: type, path: 'a.ts', properties: {} },
  lod: 0,
  position,
})

const keyWarnings = (spy: ReturnType<typeof vi.spyOn>) =>
  spy.mock.calls.filter((call: unknown[]) => String(call[0]).includes('key'))

describe('React key warnings', () => {
  afterEach(() => vi.restoreAllMocks())

  it.each<SignType>([
    'neon',
    'brass',
    'hanging',
    'highway',
    'labelTape',
    'marquee',
    'construction',
  ])('renderSign(%s) does not spread key', (signType) => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const element = renderSign({
      key: `sign-${signType}`,
      signType,
      text: 't',
      position,
      visible: true,
    })
    expect(element.key).toBe(`sign-${signType}`)
    expect(keyWarnings(spy)).toEqual([])
  })

  it.each(['class', 'function', 'interface', 'variable', 'enum', 'method'] as const)(
    'building factories do not spread key for %s',
    (type) => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const node = nodeOf(type)
      const a = createBuildingElement(node, position, new Map(), new Map(), 2, graph)
      const b = createBuildingElementAtOrigin(node, new Map(), 2, graph)
      expect(a.key).toBe(node.id)
      expect(b.key).toBe(`inner-${node.id}`)
      expect(keyWarnings(spy)).toEqual([])
    }
  )
})
