import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  cleanupStaleScratch,
  instanceId,
  prepareScratch,
  removeScratchSync,
  scratchRoot,
} from './import-scratch'

let tmp: string

function makeOtherProcessFolder(id: string, ownerAgeMs: number | null): string {
  const dir = path.join(tmp, `diagram-builder-imports-${id}`)
  fs.mkdirSync(path.join(dir, 'clone-1'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'clone-1', 'file.txt'), 'x')
  if (ownerAgeMs !== null) {
    const owner = path.join(dir, '.owner')
    fs.writeFileSync(owner, '1\n')
    const when = new Date(Date.now() - ownerAgeMs)
    fs.utimesSync(owner, when, when)
  }
  return dir
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scratch-test-')))
})

afterEach(() => {
  removeScratchSync()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('cleanupStaleScratch', () => {
  const options = () => ({ ownerStaleMs: 60_000, legacyStaleMs: 3_600_000 })

  it('removes the folder of a process that stopped touching its owner file', async () => {
    const dead = makeOtherProcessFolder('dead', 10 * 60_000)

    const removed = await cleanupStaleScratch({ ...options(), tmpDir: tmp })

    expect(removed).toEqual([dead])
    expect(fs.existsSync(dead)).toBe(false)
  })

  it('keeps the folder of a process that is still alive', async () => {
    const alive = makeOtherProcessFolder('alive', 5_000)

    await cleanupStaleScratch({ ...options(), tmpDir: tmp })

    expect(fs.existsSync(path.join(alive, 'clone-1', 'file.txt'))).toBe(true)
  })

  it('keeps its own folder even when it looks old', async () => {
    const own = scratchRoot(tmp)
    fs.mkdirSync(path.join(own, 'clone'), { recursive: true })
    const old = new Date(Date.now() - 10 * 3_600_000)
    fs.utimesSync(own, old, old)

    await cleanupStaleScratch({ ...options(), tmpDir: tmp })

    expect(fs.existsSync(own)).toBe(true)
    expect(path.basename(own)).toContain(instanceId)
  })

  it('removes an old-style folder only when it is old, and ignores everything else', async () => {
    const oldLegacy = path.join(tmp, 'diagram-builder-import-0000')
    const freshLegacy = path.join(tmp, 'diagram-builder-import-1111')
    const unrelated = path.join(tmp, 'something-else')
    for (const dir of [oldLegacy, freshLegacy, unrelated]) fs.mkdirSync(dir)
    const old = new Date(Date.now() - 5 * 3_600_000)
    fs.utimesSync(oldLegacy, old, old)
    fs.utimesSync(unrelated, old, old)

    await cleanupStaleScratch({ ...options(), tmpDir: tmp })

    expect(fs.existsSync(oldLegacy)).toBe(false)
    expect(fs.existsSync(freshLegacy)).toBe(true)
    expect(fs.existsSync(unrelated)).toBe(true)
  })

  it('removes a folder that has no owner file once the folder itself is old', async () => {
    const orphan = makeOtherProcessFolder('orphan', null)
    const old = new Date(Date.now() - 10 * 60_000)
    fs.utimesSync(orphan, old, old)

    const removed = await cleanupStaleScratch({ ...options(), tmpDir: tmp })

    expect(removed).toEqual([orphan])
  })
})

describe('prepareScratch', () => {
  it('creates this process folder with an owner file', async () => {
    const root = await prepareScratch()

    expect(fs.existsSync(path.join(root, '.owner'))).toBe(true)
    removeScratchSync()
    expect(fs.existsSync(root)).toBe(false)
  })
})
