import { describe, expect, it } from 'vitest'
import { ImportCancelledError, ImportScheduler } from './import-scheduler'

function gate() {
  let open: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    open = resolve
  })
  return { promise, open }
}

describe('ImportScheduler', () => {
  it('runs at most `limit` imports at once and starts the next when one ends', async () => {
    const scheduler = new ImportScheduler(() => 2)
    const gates = [gate(), gate(), gate(), gate()]
    const started: number[] = []
    gates.forEach((g, i) =>
      scheduler.schedule(`c${i}`, async () => {
        started.push(i)
        await g.promise
      })
    )

    expect(started).toEqual([0, 1])
    expect(scheduler.stats).toEqual({ running: 2, waiting: 2 })

    gates[0]?.open()
    await new Promise((r) => setTimeout(r, 10))
    expect(started).toEqual([0, 1, 2])

    gates.forEach((g) => g.open())
    await new Promise((r) => setTimeout(r, 10))
    expect(started).toEqual([0, 1, 2, 3])
    expect(scheduler.stats).toEqual({ running: 0, waiting: 0 })
  })

  it('keeps going after a run throws', async () => {
    const scheduler = new ImportScheduler(() => 1)
    const ran: string[] = []
    scheduler.schedule('a', async () => {
      throw new Error('boom')
    })
    scheduler.schedule('b', async () => {
      ran.push('b')
    })
    await new Promise((r) => setTimeout(r, 10))
    expect(ran).toEqual(['b'])
  })

  it('cancels a waiting import without ever running it', async () => {
    const scheduler = new ImportScheduler(() => 1)
    const blocker = gate()
    const ran: string[] = []
    scheduler.schedule('a', () => blocker.promise)
    scheduler.schedule('b', async () => {
      ran.push('b')
    })

    await scheduler.cancel('b')
    blocker.open()
    await new Promise((r) => setTimeout(r, 10))

    expect(ran).toEqual([])
    expect(scheduler.has('b')).toBe(false)
  })

  it('cancels a running import and waits until it has stopped', async () => {
    const scheduler = new ImportScheduler(() => 1)
    let stopped = false
    let reason: unknown
    scheduler.schedule(
      'a',
      (signal) =>
        new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => {
            reason = signal.reason
            setTimeout(() => {
              stopped = true
              resolve()
            }, 20)
          })
        })
    )

    await scheduler.cancel('a')

    expect(stopped).toBe(true)
    expect(reason).toBeInstanceOf(ImportCancelledError)
    expect((reason as ImportCancelledError).reason).toBe('deleted')
  })

  it('abortAll drops the waiting and stops the running', async () => {
    const scheduler = new ImportScheduler(() => 1)
    const seen: string[] = []
    scheduler.schedule(
      'a',
      (signal) => new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()))
    )
    scheduler.schedule('b', async () => {
      seen.push('b')
    })

    const ended = await scheduler.abortAll('shutdown')

    expect(ended.sort()).toEqual(['a', 'b'])
    expect(seen).toEqual([])
    expect(scheduler.stats).toEqual({ running: 0, waiting: 0 })
  })
})
