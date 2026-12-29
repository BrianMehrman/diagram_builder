/**
 * The extra district of the root is drawn and named like the root (story 14-13)
 */

import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ROOT_OVERFLOW } from '../../layout/engines/layoutKeys'
import { DistrictGrounds } from './DistrictGrounds'
import { placeNodes } from './placedNodes'

const grounds = vi.hoisted(() => ({ labels: [] as string[], colors: [] as string[] }))
const signs = vi.hoisted(() => ({ texts: [] as string[] }))

vi.mock('../../components/DistrictGround', () => ({
  DistrictGround: ({ label, color }: { label: string; color: string }) => {
    grounds.labels.push(label)
    grounds.colors.push(color)
    return null
  },
}))
vi.mock('../../components/signs', () => ({
  getSignVisibility: () => true,
  renderSign: ({ text }: { text: string }) => {
    signs.texts.push(text)
    return null
  },
}))

const arc = (id: string) => ({
  id,
  arcStart: 0,
  arcEnd: 1,
  innerRadius: 50,
  outerRadius: 70,
  ringDepth: 0,
  nodeCount: 1,
})

describe('DistrictGrounds: the extra district of the root', () => {
  it('has the ground and sign of the root, and its color', () => {
    grounds.labels.length = 0
    grounds.colors.length = 0
    signs.texts.length = 0
    render(
      <DistrictGrounds
        districtArcs={[arc(ROOT_OVERFLOW), arc('src')]}
        districts={[]}
        colorOf={(id) => `color:${id}`}
      />
    )
    expect(grounds.labels).toEqual(['.', 'src'])
    expect(grounds.colors).toEqual(['color:.', 'color:src'])
    expect(signs.texts).toEqual(['top-level files', 'src'])
    expect(JSON.stringify([...grounds.labels, ...signs.texts])).not.toContain('overflow')
  })

  it('colors the plots of the extra district as the root', () => {
    const colors: string[] = []
    placeNodes(
      [
        {
          id: ROOT_OVERFLOW,
          arc: arc(ROOT_OVERFLOW),
          blocks: [
            {
              fileId: 'f',
              position: { x: 0, y: 0, z: 0 },
              footprint: { width: 20, depth: 20 },
              children: [],
            },
          ],
        },
      ],
      new Map(),
      (id) => {
        colors.push(id)
        return 'c'
      }
    )
    expect(colors).toEqual(['.'])
  })
})
