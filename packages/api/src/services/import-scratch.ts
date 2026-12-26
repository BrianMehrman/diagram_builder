/**
 * Where this API process keeps the folders it clones into, and how leftovers are found.
 *
 * Each process owns one folder, `diagram-builder-imports-<instance id>`, under the temp
 * directory. The id is random per process, so two API processes on one machine (or in one
 * pod, or after a restart) never share a folder. While a process runs it touches the
 * `.owner` file in its folder on a timer. At start-up a process removes only the folders of
 * other processes whose `.owner` file has not been touched for a while: a live process keeps
 * touching it, so its folder is never removed from under it.
 */

import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { logger } from '../logger'

/** Identifies this API process among all that may use the same database or machine */
export const instanceId = randomUUID()

const ROOT_PREFIX = 'diagram-builder-imports-'
/** The flat folders earlier versions made: `diagram-builder-import-<uuid>` */
const LEGACY_PREFIX = 'diagram-builder-import-'
const OWNER_FILE = '.owner'

export function scratchRoot(tmpDir: string = os.tmpdir()): string {
  return path.join(tmpDir, `${ROOT_PREFIX}${instanceId}`)
}

/** Creates this process's folder and marks it as alive. Returns its path. */
export async function prepareScratch(): Promise<string> {
  const root = scratchRoot()
  await fs.mkdir(root, { recursive: true })
  await touchOwner()
  return root
}

/** Tells other processes this one is alive and still using its folder */
export async function touchOwner(): Promise<void> {
  const file = path.join(scratchRoot(), OWNER_FILE)
  const now = new Date()
  await fs.writeFile(file, `${process.pid}\n`).catch(() => undefined)
  await fs.utimes(file, now, now).catch(() => undefined)
}

/** Removes this process's folder. Synchronous, so it also works in an `exit` handler. */
export function removeScratchSync(): void {
  try {
    rmSync(scratchRoot(), { recursive: true, force: true })
  } catch {
    // Nothing more to do while exiting
  }
}

export interface StaleScratchOptions {
  /** A folder of another process is stale when its `.owner` file is older than this */
  ownerStaleMs: number
  /** An old-style folder is stale when it was last changed longer ago than this */
  legacyStaleMs: number
  tmpDir?: string
  now?: number
}

/**
 * Removes the clone folders left by processes that are gone. Never this process's folder,
 * and never one whose owner still touches its `.owner` file.
 *
 * @returns The folders removed
 */
export async function cleanupStaleScratch(options: StaleScratchOptions): Promise<string[]> {
  const tmpDir = options.tmpDir ?? os.tmpdir()
  const now = options.now ?? Date.now()
  const own = path.basename(scratchRoot(tmpDir))
  const removed: string[] = []

  const entries = await fs.readdir(tmpDir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === own) continue
    const full = path.join(tmpDir, entry.name)

    let staleAfter: number
    let touched: number | undefined
    if (entry.name.startsWith(ROOT_PREFIX)) {
      staleAfter = options.ownerStaleMs
      touched = (await fs.stat(path.join(full, OWNER_FILE)).catch(() => undefined))?.mtimeMs
    } else if (entry.name.startsWith(LEGACY_PREFIX)) {
      staleAfter = options.legacyStaleMs
    } else {
      continue
    }
    touched ??= (await fs.stat(full).catch(() => undefined))?.mtimeMs
    if (touched === undefined || now - touched <= staleAfter) continue

    await fs.rm(full, { recursive: true, force: true }).then(
      () => removed.push(full),
      (error: unknown) =>
        logger.warn('Failed to remove a leftover clone folder', {
          folder: full,
          error: error instanceof Error ? error.message : String(error),
        })
    )
  }
  return removed
}

// Whatever ends this process, its clones go with it
process.once('exit', removeScratchSync)
