import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useCanvasStore } from '../canvas/store'
import { startPositionSender, POSITION_INTERVAL_MS } from './positionSender'
import type { CollaborationSocket } from './connection'

describe('startPositionSender', () => {
  const emit = vi.fn()
  const socket = { emit } as unknown as CollaborationSocket

  beforeEach(() => {
    vi.useFakeTimers()
    emit.mockClear()
    useCanvasStore.getState().reset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const moveTo = (x: number) => useCanvasStore.getState().setCamera({ position: { x, y: 1, z: 1 } })

  it('sends the current camera as soon as it starts', () => {
    const stop = startPositionSender(socket)
    expect(emit).toHaveBeenCalledTimes(1)
    expect(emit).toHaveBeenCalledWith(
      'position.update',
      expect.objectContaining({ position: expect.anything() })
    )
    stop()
  })

  it('sends at most once per interval and the last position wins', () => {
    const stop = startPositionSender(socket)
    emit.mockClear()
    for (let x = 1; x <= 50; x++) moveTo(x)
    expect(emit).not.toHaveBeenCalled()

    vi.advanceTimersByTime(POSITION_INTERVAL_MS)
    expect(emit).toHaveBeenCalledTimes(1)
    expect(emit.mock.calls[0]?.[1].position.x).toBe(50)
    stop()
  })

  it('stops sending when stopped', () => {
    const stop = startPositionSender(socket)
    emit.mockClear()
    moveTo(5)
    stop()
    vi.advanceTimersByTime(POSITION_INTERVAL_MS * 3)
    moveTo(6)
    vi.advanceTimersByTime(POSITION_INTERVAL_MS * 3)
    expect(emit).not.toHaveBeenCalled()
  })
})
