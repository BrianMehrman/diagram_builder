import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MethodSignature } from './MethodSignature'
import { VISIBILITY_BADGE } from './methodDetails'
import { VISIBILITY_HEX } from '../visibilityPalette'
import type { IVMNode } from '../../../shared/types'

const position = { x: 0, y: 0, z: 0 }

const method = (name: string, properties: Record<string, unknown> = {}): IVMNode => ({
  id: `src/a b.ts:A.${name}`,
  type: 'method',
  lod: 5,
  position,
  parentId: 'A',
  metadata: { label: `A.${name}`, path: 'a.ts', properties },
})

const parent: IVMNode = {
  id: 'A',
  type: 'class',
  lod: 4,
  position,
  metadata: { label: 'A', path: 'a.ts' },
}

const signature = () => screen.getByTestId('method-signature')

const channel = (value: number): number => {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two `#rrggbb` colours */
function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

const privateMethod: IVMNode = {
  id: 'A.hidden',
  type: 'method',
  lod: 5,
  position: { x: 0, y: 0, z: 0 },
  parentId: 'A',
  metadata: { label: 'A.hidden', path: 'a.ts', properties: { visibility: 'private' } },
}

describe('MethodSignature', () => {
  it('shows a public async method with two parameters and a return type', () => {
    render(
      <MethodSignature
        method={method('run', {
          visibility: 'public',
          isAsync: true,
          parameters: 2,
          returnType: 'string',
        })}
      />
    )
    const text = signature().textContent ?? ''
    expect(text).toContain('async')
    expect(text).toContain('run (2 params)')
    expect(text).toContain('→ string')
    expect(screen.getByTitle('public').textContent).toContain('pub')
  })

  it('uses the font-mono dark card', () => {
    render(<MethodSignature method={method('run')} />)
    expect(signature().className).toContain('font-mono')
  })

  it('shows the tags static and gen', () => {
    render(<MethodSignature method={method('run', { isStatic: true, isGenerator: true })} />)
    const text = signature().textContent ?? ''
    expect(text).toContain('static')
    expect(text).toContain('gen')
    expect(text).not.toContain('async')
  })

  it('shows () for zero or absent parameters, never 0 params', () => {
    const { rerender } = render(<MethodSignature method={method('run', { parameters: 0 })} />)
    expect(signature().textContent).toContain('run()')
    expect(signature().textContent).not.toContain('0 params')
    rerender(<MethodSignature method={method('run')} />)
    expect(signature().textContent).toContain('run()')
  })

  it('says 1 param in the singular', () => {
    render(<MethodSignature method={method('run', { parameters: 1 })} />)
    expect(signature().textContent).toContain('run (1 param)')
    expect(signature().textContent).not.toContain('1 params')
  })

  it('shows no arrow without a return type', () => {
    render(<MethodSignature method={method('run', { returnType: '' })} />)
    expect(signature().textContent).not.toContain('→')
    expect(signature().textContent).not.toContain('undefined')
    expect(signature().textContent).not.toContain('void')
  })

  it('shows a constructor as constructor() in the constructor colour, without a badge', () => {
    render(<MethodSignature method={method('constructor', { visibility: 'public' })} />)
    expect(signature().textContent).toContain('constructor()')
    expect(screen.queryByTitle('public')).toBeNull()
    expect(screen.getByText('constructor').style.color).not.toBe('')
    const probe = document.createElement('span')
    probe.style.color = VISIBILITY_HEX.constructor
    expect(screen.getByText('constructor').style.color).toBe(probe.style.color)
  })

  it('shows the count of a constructor with parameters, also for __init__', () => {
    render(<MethodSignature method={method('__init__', { parameters: 1 })} />)
    expect(signature().textContent).toContain('__init__ (1 param)')
  })

  it('gives the visibility as a full word to screen readers and as a title', () => {
    render(<MethodSignature method={method('run', { visibility: 'protected' })} />)
    const badge = screen.getByTitle('protected')
    expect(badge.textContent).toContain('pro')
    expect(badge.textContent).toContain('protected')
    expect(badge.querySelector('.sr-only')?.textContent).toBe('protected')
    expect(badge.querySelector('[aria-hidden="true"]')?.textContent).toBe('pro')
  })

  it('shows no badge and no crash for missing fields', () => {
    const bare = { ...method('run'), metadata: { label: 'A.run' } } as IVMNode
    render(<MethodSignature method={bare} />)
    expect(signature().textContent).toContain('run()')
    expect(signature().textContent).not.toContain('undefined')
    expect(screen.queryByTestId('visibility-badge')).toBeNull()
  })

  it('has a badge text with a contrast of at least 4.5:1 on its colour', () => {
    for (const key of ['public', 'protected', 'private'] as const) {
      const { background, color } = VISIBILITY_BADGE[key]
      expect(background).toBe(VISIBILITY_HEX[key])
      expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(4.5)
    }
  })

  describe('parent class', () => {
    it('is a button with an accessible name that says what it does', () => {
      const onNavigate = vi.fn()
      render(
        <MethodSignature method={method('run')} parent={parent} onNavigateToParent={onNavigate} />
      )
      const button = screen.getByRole('button', { name: 'Go to parent class A' })
      expect(screen.getByText('Parent class')).toBeDefined()
      fireEvent.click(button)
      expect(onNavigate).toHaveBeenCalledTimes(1)
    })

    it('has no row without a parent', () => {
      render(<MethodSignature method={method('run')} />)
      expect(screen.queryByText('Parent class')).toBeNull()
      expect(screen.queryByRole('button')).toBeNull()
    })

    it('uses no id built from the node id', () => {
      const { container } = render(<MethodSignature method={method('run')} parent={parent} />)
      for (const el of container.querySelectorAll('[id]')) {
        expect(el.id).not.toContain(' ')
        expect(el.id).not.toContain('src/')
      }
    })
  })

  it('writes the name of a private method in the light text color, not in gray on dark', () => {
    render(<MethodSignature method={privateMethod} />)
    expect(screen.getByText('hidden').style.color).toBe('')
  })
})
