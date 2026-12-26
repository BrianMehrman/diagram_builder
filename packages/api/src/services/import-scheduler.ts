/**
 * Limits how many imports run at once; the rest wait their turn (in order) and can be
 * cancelled while waiting or running.
 */

import { logger } from '../logger'

/** Why an import was stopped from outside */
export class ImportCancelledError extends Error {
  constructor(public readonly reason: 'deleted' | 'shutdown') {
    super(
      reason === 'deleted' ? 'Import cancelled: the codebase was deleted' : 'Import interrupted'
    )
    this.name = 'ImportCancelledError'
  }
}

type Run = (signal: AbortSignal) => Promise<void>

interface Entry {
  id: string
  run: Run
  controller: AbortController
  /** Settles when the run is over, or at once when it never started */
  done: Promise<void>
  finish: () => void
  started: boolean
}

export class ImportScheduler {
  private readonly queue: Entry[] = []
  private readonly running = new Map<string, Entry>()

  constructor(private readonly limit: () => number) {}

  /** Queues a run; it starts as soon as fewer than `limit()` runs are active */
  schedule(id: string, run: Run): void {
    let finish: () => void = () => undefined
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    this.queue.push({ id, run, controller: new AbortController(), done, finish, started: false })
    this.pump()
  }

  /** Whether this import is waiting or running here */
  has(id: string): boolean {
    return this.running.has(id) || this.queue.some((entry) => entry.id === id)
  }

  get stats(): { running: number; waiting: number } {
    return { running: this.running.size, waiting: this.queue.length }
  }

  /** Stops one import. Resolves once it is no longer running (at once if it never started). */
  async cancel(id: string, reason: 'deleted' | 'shutdown' = 'deleted'): Promise<void> {
    const waiting = this.queue.findIndex((entry) => entry.id === id)
    if (waiting >= 0) {
      const [entry] = this.queue.splice(waiting, 1)
      entry?.finish()
      return
    }
    const entry = this.running.get(id)
    if (entry) {
      entry.controller.abort(new ImportCancelledError(reason))
      await entry.done
    }
  }

  /** Drops everything waiting and stops everything running. Resolves when all have ended. */
  async abortAll(reason: 'deleted' | 'shutdown' = 'shutdown'): Promise<string[]> {
    const dropped = this.queue.splice(0).map((entry) => {
      entry.finish()
      return entry.id
    })
    const active = [...this.running.values()]
    for (const entry of active) entry.controller.abort(new ImportCancelledError(reason))
    await Promise.all(active.map((entry) => entry.done))
    return [...dropped, ...active.map((entry) => entry.id)]
  }

  private pump(): void {
    while (this.running.size < Math.max(1, this.limit()) && this.queue.length > 0) {
      const entry = this.queue.shift()
      if (!entry) return
      entry.started = true
      this.running.set(entry.id, entry)
      void entry
        .run(entry.controller.signal)
        .catch((error: unknown) => {
          // The run reports its own failures; this only keeps the queue moving
          logger.error('import run ended with an unhandled error', {
            codebaseId: entry.id,
            error: error instanceof Error ? error.message : String(error),
          })
        })
        .finally(() => {
          this.running.delete(entry.id)
          entry.finish()
          this.pump()
        })
    }
  }
}
