/**
 * When a batch is sent, by a clock that the test moves. The tests of the server check that the
 * batches arrive; there the time depends on how busy the machine is.
 */

import type { Server } from 'socket.io'
import type { UserPosition } from '@diagram-builder/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PositionBatcher } from './position-batcher'

const at = (userId: string, z: number): UserPosition => ({
  userId,
  position: { x: 0, y: 0, z },
  target: { x: 0, y: 0, z: 0 },
  timestamp: 0,
})

describe('PositionBatcher', () => {
  /** Each batch: the session, and [user, z] of its positions */
  let sent: Array<[string, Array<[string, number]>]>
  let batcher: PositionBatcher

  beforeEach(() => {
    vi.useFakeTimers()
    sent = []
    const io = {
      to: (session: string) => ({
        emit: (_event: string, { positions }: { positions: UserPosition[] }) =>
          sent.push([session, positions.map((p) => [p.userId, p.position.z])]),
      }),
    }
    batcher = new PositionBatcher(io as unknown as Server, { batchWindowMs: 50 })
  })
  afterEach(() => void vi.useRealTimers())

  it('sends one batch 50 ms after the first update, with the latest of each user', () => {
    batcher.addUpdate('s', at('a', 10))
    vi.advanceTimersByTime(30)
    batcher.addUpdate('s', at('a', 20))
    batcher.addUpdate('s', at('b', 5))
    batcher.addUpdate('s', at('a', 30))
    vi.advanceTimersByTime(19)
    expect(sent).toEqual([])
    vi.advanceTimersByTime(1)
    const latest = [
      ['a', 30],
      ['b', 5],
    ]
    expect(sent).toEqual([['s', expect.arrayContaining(latest)]])
    expect(sent[0]?.[1]).toHaveLength(2)
    vi.advanceTimersByTime(1000)
    expect(sent).toHaveLength(1)
  })

  it('sends another batch for an update after the first window', () => {
    batcher.addUpdate('s', at('a', 10))
    vi.advanceTimersByTime(50)
    batcher.addUpdate('s', at('a', 20))
    vi.advanceTimersByTime(50)
    expect(sent).toEqual([
      ['s', [['a', 10]]],
      ['s', [['a', 20]]],
    ])
  })
})
