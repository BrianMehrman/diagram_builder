// @vitest-environment jsdom
/**
 * useGlobalKeyboardShortcuts Hook Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useGlobalKeyboardShortcuts } from './useGlobalKeyboardShortcuts'
import { useSearchStore } from '../../features/navigation/searchStore'
import { useCanvasStore } from '../../features/canvas/store'
import { useEdgeFilterStore } from '../../features/canvas/edgeFilterStore'
import { frameCity } from '../../features/canvas/cityFraming'
import { useUIStore } from '../stores/uiStore'
import { useToastStore } from '../../features/feedback/toastStore'
import type { IVMNode } from '../types'

// Mock clipboard
const mockClipboard = {
  writeText: vi.fn().mockResolvedValue(undefined),
}
Object.assign(navigator, { clipboard: mockClipboard })

// Mock window.location
const originalLocation = window.location
beforeEach(() => {
  Object.defineProperty(window, 'location', {
    value: {
      origin: 'http://localhost:8742',
      pathname: '/workspace/123',
    },
    writable: true,
  })
})
afterEach(() => {
  Object.defineProperty(window, 'location', {
    value: originalLocation,
    writable: true,
  })
})

// Sample nodes
const mockNodes: IVMNode[] = [
  {
    id: 'file-1',
    type: 'file',
    label: 'index.ts',
    metadata: {},
    position: { x: 0, y: 0, z: 0 },
    lod: 0,
  },
  {
    id: 'class-1',
    type: 'class',
    label: 'MyClass',
    metadata: { file: 'file-1' },
    position: { x: 1, y: 1, z: 1 },
    lod: 1,
  },
]

/**
 * Simulate a keydown event
 */
function simulateKeyDown(
  key: string,
  options: {
    ctrlKey?: boolean
    metaKey?: boolean
    shiftKey?: boolean
    altKey?: boolean
    repeat?: boolean
    target?: HTMLElement
  } = {}
): void {
  const event = new KeyboardEvent('keydown', {
    key,
    ctrlKey: options.ctrlKey ?? false,
    metaKey: options.metaKey ?? false,
    shiftKey: options.shiftKey ?? false,
    altKey: options.altKey ?? false,
    repeat: options.repeat ?? false,
    bubbles: true,
    cancelable: true,
  })

  if (options.target) {
    Object.defineProperty(event, 'target', { value: options.target })
  }

  window.dispatchEvent(event)
}

describe('useGlobalKeyboardShortcuts', () => {
  beforeEach(() => {
    // Reset all stores
    useSearchStore.getState().closeSearch()
    useCanvasStore.getState().reset()
    useUIStore.getState().reset()
    useToastStore.getState().clearAllToasts()
    mockClipboard.writeText.mockClear()
  })

  describe('ESC key', () => {
    it('closes help modal when open', () => {
      useUIStore.getState().openHelpModal()
      expect(useUIStore.getState().isHelpModalOpen).toBe(true)

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('Escape')

      expect(useUIStore.getState().isHelpModalOpen).toBe(false)
    })

    it('closes search modal when open (and help closed)', () => {
      useSearchStore.getState().openSearch()
      expect(useSearchStore.getState().isOpen).toBe(true)

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('Escape')

      expect(useSearchStore.getState().isOpen).toBe(false)
    })

    it('deselects node when no modals open', () => {
      useCanvasStore.getState().selectNode('file-1')
      expect(useCanvasStore.getState().selectedNodeId).toBe('file-1')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('Escape')

      expect(useCanvasStore.getState().selectedNodeId).toBeNull()
    })

    it('prioritizes help modal over search modal', () => {
      useUIStore.getState().openHelpModal()
      useSearchStore.getState().openSearch()

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('Escape')

      // Help modal closed, search still open
      expect(useUIStore.getState().isHelpModalOpen).toBe(false)
      expect(useSearchStore.getState().isOpen).toBe(true)
    })

    it('works even when typing in input fields', () => {
      useUIStore.getState().openHelpModal()

      const input = document.createElement('input')
      document.body.appendChild(input)

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('Escape', { target: input })

      expect(useUIStore.getState().isHelpModalOpen).toBe(false)

      document.body.removeChild(input)
    })
  })

  describe('Home key', () => {
    it('flies to the overview of the city, not to one of its files', () => {
      const onFlyToView = vi.fn()
      useCanvasStore.getState().setLayoutPositions(
        new Map([
          ['file-1', { x: 0, y: 0, z: 0 }],
          ['class-1', { x: 100, y: 0, z: 0 }],
        ])
      )

      renderHook(() => useGlobalKeyboardShortcuts({ nodes: mockNodes, onFlyToView }))
      simulateKeyDown('Home')

      expect(onFlyToView).toHaveBeenCalledTimes(1)
      expect(onFlyToView).toHaveBeenCalledWith(
        frameCity([
          { x: 0, y: 0, z: 0 },
          { x: 100, y: 0, z: 0 },
        ])
      )
      // The middle of the city, 85 away from it: nowhere near a single file
      expect(onFlyToView.mock.calls[0]?.[0].target).toEqual({ x: 50, y: 0, z: 0 })
    })

    it('uses the positions of the parser until the city has a layout', () => {
      const onFlyToView = vi.fn()

      renderHook(() => useGlobalKeyboardShortcuts({ nodes: mockNodes, onFlyToView }))
      simulateKeyDown('Home')

      expect(onFlyToView).toHaveBeenCalledWith(
        frameCity([
          { x: 0, y: 0, z: 0 },
          { x: 1, y: 1, z: 1 },
        ])
      )
    })

    it('works when the city is empty', () => {
      const onFlyToView = vi.fn()

      renderHook(() => useGlobalKeyboardShortcuts({ nodes: [], onFlyToView }))
      simulateKeyDown('Home')

      expect(onFlyToView).toHaveBeenCalledWith(frameCity([]))
    })

    it('does not trigger when modal is open', () => {
      const onFlyToView = vi.fn()
      useSearchStore.getState().openSearch()

      renderHook(() => useGlobalKeyboardShortcuts({ nodes: mockNodes, onFlyToView }))
      simulateKeyDown('Home')

      expect(onFlyToView).not.toHaveBeenCalled()
    })

    it('does not trigger when typing in input', () => {
      const onFlyToView = vi.fn()
      const input = document.createElement('input')
      document.body.appendChild(input)

      renderHook(() => useGlobalKeyboardShortcuts({ nodes: mockNodes, onFlyToView }))
      simulateKeyDown('Home', { target: input })

      expect(onFlyToView).not.toHaveBeenCalled()

      document.body.removeChild(input)
    })
  })

  describe('C key - toggle control mode', () => {
    it('toggles from orbit to fly mode', () => {
      expect(useCanvasStore.getState().controlMode).toBe('orbit')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('c')

      expect(useCanvasStore.getState().controlMode).toBe('fly')
    })

    it('toggles from fly to orbit mode', () => {
      useCanvasStore.getState().setControlMode('fly')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('c')

      expect(useCanvasStore.getState().controlMode).toBe('orbit')
    })

    it('shows toast notification on toggle', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('c')

      const toasts = useToastStore.getState().toasts
      expect(toasts.length).toBe(1)
      expect(toasts[0]?.type).toBe('success')
      expect(toasts[0]?.title).toContain('Fly')
    })

    it('does not trigger with Ctrl+C', () => {
      expect(useCanvasStore.getState().controlMode).toBe('orbit')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('c', { ctrlKey: true })

      expect(useCanvasStore.getState().controlMode).toBe('orbit')
    })

    it('does not trigger when modal is open', () => {
      useSearchStore.getState().openSearch()

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('c')

      expect(useCanvasStore.getState().controlMode).toBe('orbit')
    })
  })

  describe('U key - underground pipes', () => {
    const pipesVisible = () => useCanvasStore.getState().citySettings.undergroundVisible

    beforeEach(() => {
      useCanvasStore.setState((state) => ({
        citySettings: { ...state.citySettings, undergroundVisible: false },
      }))
    })

    it('shows the pipes, and hides them when pressed again', () => {
      renderHook(() => useGlobalKeyboardShortcuts())

      act(() => simulateKeyDown('u'))
      expect(pipesVisible()).toBe(true)

      act(() => simulateKeyDown('u'))
      expect(pipesVisible()).toBe(false)
    })

    it('says whether the pipes are now on or off', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      const lastTitle = () => useToastStore.getState().toasts.at(-1)?.title

      act(() => simulateKeyDown('u'))
      expect(lastTitle()).toBe('Underground pipes ON')

      act(() => simulateKeyDown('u'))
      expect(lastTitle()).toBe('Underground pipes OFF')
    })

    it('does not trigger with Ctrl+U', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      act(() => simulateKeyDown('u', { ctrlKey: true }))
      expect(pipesVisible()).toBe(false)
    })
  })

  describe('S key - skin', () => {
    const skin = () => useCanvasStore.getState().activeSkin
    beforeEach(() => useCanvasStore.getState().reset())

    it('switches the skin and back, and remembers it', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      act(() => simulateKeyDown('s'))
      expect(skin()).toBe('gardener')
      expect(localStorage.getItem('diagram-builder:skin')).toBe('gardener')
      act(() => simulateKeyDown('s'))
      expect(skin()).toBe('architect')
      expect(localStorage.getItem('diagram-builder:skin')).toBe('architect')
    })

    it('switches once while the key is held down', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      act(() => simulateKeyDown('s'))
      act(() => simulateKeyDown('s', { repeat: true }))
      expect(skin()).toBe('gardener')
    })

    it('works with Caps Lock on, but not with Shift', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      act(() => simulateKeyDown('S', { shiftKey: true }))
      expect(skin()).toBe('architect')
      act(() => simulateKeyDown('S'))
      expect(skin()).toBe('gardener')
    })

    it('does nothing in fly mode, where it moves back, or with Ctrl', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      act(() => simulateKeyDown('s', { ctrlKey: true }))
      expect(skin()).toBe('architect')
      act(() => useCanvasStore.getState().toggleControlMode())
      act(() => simulateKeyDown('s'))
      expect(skin()).toBe('architect')
    })
  })

  describe('Ctrl+Shift+S - share viewpoint', () => {
    it('copies viewpoint link to clipboard', async () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('S', { ctrlKey: true, shiftKey: true })

      // Wait for async clipboard operation
      await vi.waitFor(() => {
        expect(mockClipboard.writeText).toHaveBeenCalled()
      })

      const link = mockClipboard.writeText.mock.calls[0]?.[0] as string
      expect(link).toContain('http://localhost:8742/workspace/123')
      expect(link).toContain('skin=')
      expect(link).toContain('cx=')
      expect(link).toContain('cy=')
      expect(link).toContain('zoom=')
    })

    it('includes selected node in link', async () => {
      useCanvasStore.getState().selectNode('file-1')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('S', { ctrlKey: true, shiftKey: true })

      await vi.waitFor(() => {
        expect(mockClipboard.writeText).toHaveBeenCalled()
      })

      const link = mockClipboard.writeText.mock.calls[0]?.[0] as string
      expect(link).toContain('node=file-1')
    })

    it('has the edge filter in the link', async () => {
      useEdgeFilterStore.getState().setPath('packages/api')
      useEdgeFilterStore.getState().setDirection('out')

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('S', { ctrlKey: true, shiftKey: true })

      await vi.waitFor(() => {
        expect(mockClipboard.writeText).toHaveBeenCalled()
      })

      const link = new URL(mockClipboard.writeText.mock.calls[0]?.[0] as string)
      expect(link.searchParams.get('touch')).toBe('packages/api')
      expect(link.searchParams.get('dir')).toBe('out')
      useEdgeFilterStore.getState().resetFilter()
    })

    it('shows success toast on copy', async () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('S', { ctrlKey: true, shiftKey: true })

      await vi.waitFor(() => {
        const toasts = useToastStore.getState().toasts
        expect(toasts.length).toBe(1)
        expect(toasts[0]?.type).toBe('success')
        expect(toasts[0]?.title).toContain('copied')
      })
    })

    it('works with Meta key (Mac)', async () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('S', { metaKey: true, shiftKey: true })

      await vi.waitFor(() => {
        expect(mockClipboard.writeText).toHaveBeenCalled()
      })
    })
  })

  describe('? key - open help modal', () => {
    it('opens help modal', () => {
      expect(useUIStore.getState().isHelpModalOpen).toBe(false)

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('?')

      expect(useUIStore.getState().isHelpModalOpen).toBe(true)
    })

    it('also works with Shift+/', () => {
      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('/', { shiftKey: true })

      expect(useUIStore.getState().isHelpModalOpen).toBe(true)
    })

    it('does not trigger when typing in input', () => {
      const input = document.createElement('input')
      document.body.appendChild(input)

      renderHook(() => useGlobalKeyboardShortcuts())
      simulateKeyDown('?', { target: input })

      expect(useUIStore.getState().isHelpModalOpen).toBe(false)

      document.body.removeChild(input)
    })
  })

  describe('enabled option', () => {
    it('disables all shortcuts when enabled=false', () => {
      renderHook(() => useGlobalKeyboardShortcuts({ enabled: false }))

      simulateKeyDown('c')
      expect(useCanvasStore.getState().controlMode).toBe('orbit')

      simulateKeyDown('?')
      expect(useUIStore.getState().isHelpModalOpen).toBe(false)
    })
  })

  describe('cleanup', () => {
    it('removes event listener on unmount', () => {
      const addSpy = vi.spyOn(window, 'addEventListener')
      const removeSpy = vi.spyOn(window, 'removeEventListener')

      const { unmount } = renderHook(() => useGlobalKeyboardShortcuts())

      expect(addSpy).toHaveBeenCalledWith('keydown', expect.any(Function))

      unmount()

      expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function))

      addSpy.mockRestore()
      removeSpy.mockRestore()
    })
  })
})
