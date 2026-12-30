import { describe, it, expect, beforeEach } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { methodColor } from '../interior/methodLook'
import { VISIBILITY_HEX } from '../visibilityPalette'
import { VisibilityLegend } from './VisibilityLegend'
import type { IVMNode } from '../../../shared/types'
import type { InsideMethod } from '../interior/insideMethods'

beforeEach(() => {
  useCanvasStore.getState().reset()
})

const ROWS = [
  ['Public', 'public'],
  ['Protected', 'protected'],
  ['Private', 'private'],
  ['Constructor (rooms only)', 'constructor'],
] as const

function dotOf(label: string): HTMLElement {
  const item = screen.getByText(label).closest('li') as HTMLElement
  return item.querySelector('[aria-hidden="true"]') as HTMLElement
}

function method(name: string, visibility?: string): InsideMethod {
  const node = {
    id: name,
    type: 'method',
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: name, path: 'x.ts', properties: { visibility } },
  } as unknown as IVMNode
  return { name, node } as unknown as InsideMethod
}

describe('VisibilityLegend', () => {
  it('has a heading and a list named by it', () => {
    render(<VisibilityLegend />)
    const heading = screen.getByRole('heading', { name: 'Method Visibility' })
    const list = screen.getByRole('list', { name: 'Method Visibility' })
    expect(list.getAttribute('aria-labelledby')).toBe(heading.id)
  })

  it('lists four rows in order, with no static row', () => {
    render(<VisibilityLegend />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((li) => li.textContent?.replace('●', '').trim())).toEqual(
      ROWS.map(([label]) => label)
    )
    expect(screen.queryByText('Static')).toBeNull()
  })

  it.each(ROWS)('draws %s with its palette colour on a hidden dot', (label, key) => {
    render(<VisibilityLegend />)
    const dot = dotOf(label)
    expect(dot.style.color).not.toBe('')
    const probe = document.createElement('span')
    probe.style.color = VISIBILITY_HEX[key]
    expect(dot.style.color).toBe(probe.style.color)
  })

  it('has labels that are not coloured by the palette', () => {
    render(<VisibilityLegend />)
    expect(screen.getByText('Public').className).not.toMatch(/text-blue/)
    expect(screen.getByText('Public').style.color).toBe('')
  })

  it('shows the dot colours that methodColor gives the rooms', () => {
    render(<VisibilityLegend />)
    const probe = document.createElement('span')
    const cases: [string, InsideMethod][] = [
      ['Public', method('a', 'public')],
      ['Protected', method('b', 'protected')],
      ['Private', method('c', 'private')],
      ['Constructor (rooms only)', method('constructor', 'public')],
    ]
    for (const [label, m] of cases) {
      probe.style.color = methodColor(m)
      expect(dotOf(label).style.color).toBe(probe.style.color)
    }
  })

  it('says where the colours are drawn, in the words of the skin', () => {
    render(<VisibilityLegend />)
    screen.getByText('Floors and rooms')
    act(() => useCanvasStore.getState().setActiveSkin('gardener'))
    screen.getByText('Leaf clusters inside a tree')
    // A floor shows the visibility of a constructor; in the garden every cluster of one is green
    screen.getByText('Constructor')
    expect(screen.queryByText('Floors and rooms')).toBeNull()
  })
})
