/**
 * Runs the parser pipeline in a child process (see parse-worker.ts) with a timeout.
 *
 * - The API process stays responsive while a repository is parsed.
 * - When PARSE_TIMEOUT_MS passes, the child is killed, which stops the parse.
 * - A crash, a kill or an error in the child rejects the promise; nothing is stored from it.
 * - The clone directory is owned by this module and removed on every outcome.
 */

import { fork, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { IVMGraph } from '@diagram-builder/core'
import type { RepositoryConfig } from '@diagram-builder/parser'
import { redactSecrets } from '@diagram-builder/parser'
import { logger } from '../logger'
import { prepareScratch } from './import-scratch'

export interface ParseWorkerRequest {
  repoConfig: RepositoryConfig
  name: string
}

export type ParseWorkerReply =
  | { type: 'result'; ivm: IVMGraph }
  | { type: 'error'; message: string }

export interface ParseRunOptions {
  /** Stop the parse after this many milliseconds */
  timeoutMs: number
  /** Stops the parse when aborted; the promise then rejects with the signal's reason */
  signal?: AbortSignal
  /** Replaces the parse worker. For tests only. */
  worker?: { script: string; execArgv: string[] }
}

/** Why a parse was aborted, as an Error */
function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new Error('The parse was aborted')
}

export class ParseTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(
      `Parsing timed out after ${timeoutMs >= 1000 ? `${Math.round(timeoutMs / 1000)} seconds` : `${timeoutMs} ms`} and was stopped`
    )
    this.name = 'ParseTimeoutError'
  }
}

const activeChildren = new Set<ChildProcess>()

/** Stops every running parse. Called when the API shuts down. */
export function killActiveParsers(): void {
  for (const child of activeChildren) {
    killTree(child)
  }
  activeChildren.clear()
}

/**
 * Kills the child and everything it started (the `git clone` in particular). The child runs in
 * its own process group, so signalling the negative pid reaches all of it.
 */
function killTree(child: ChildProcess): void {
  if (child.pid !== undefined && process.platform !== 'win32') {
    try {
      process.kill(-child.pid, 'SIGKILL')
      return
    } catch {
      // The group is already gone, or was never made; fall through to the child itself
    }
  }
  child.kill('SIGKILL')
}

process.once('exit', killActiveParsers)

/** Process ids of the parses running now */
export function activeParserPids(): number[] {
  return [...activeChildren].flatMap((child) => (child.pid === undefined ? [] : [child.pid]))
}

/**
 * Where the worker is, and how to start it. Compiled builds have parse-worker.js next to this
 * file. Under `tsx` (npm run dev) only the .ts file exists, and the child needs tsx too.
 */
export function resolveWorker(
  directory: string = __dirname,
  execArgv: string[] = process.execArgv
): { script: string; execArgv: string[] } {
  const compiled = path.join(directory, 'parse-worker.js')
  if (existsSync(compiled)) {
    return { script: compiled, execArgv }
  }
  const source = path.join(directory, 'parse-worker.ts')
  const hasTsx = execArgv.some((arg) => arg.includes('tsx'))
  return { script: source, execArgv: hasTsx ? execArgv : [...execArgv, '--import', 'tsx'] }
}

/**
 * Parses a repository in a child process and returns its graph.
 *
 * @param repoConfig - What to parse. For Git sources a private clone directory is added.
 * @param name - Repository name for the graph metadata
 * @throws ParseTimeoutError when the time limit passes; Error for any other failure
 */
export async function runParseInChild(
  repoConfig: RepositoryConfig,
  name: string,
  options: ParseRunOptions
): Promise<IVMGraph> {
  const secrets = [repoConfig.auth?.token]
  // Clones go in this process's own folder, which other processes leave alone while we run
  const cloneDir = repoConfig.url ? path.join(await prepareScratch(), randomUUID()) : undefined
  const config: RepositoryConfig = { ...repoConfig, ...(cloneDir && { cloneDir }) }

  try {
    return await runChild({ repoConfig: config, name }, options, secrets)
  } finally {
    if (cloneDir) {
      await fs.rm(cloneDir, { recursive: true, force: true }).catch((error: unknown) => {
        logger.warn('Failed to remove clone directory', {
          cloneDir,
          error: redactSecrets(error instanceof Error ? error.message : String(error), secrets),
        })
      })
    }
  }
}

function runChild(
  request: ParseWorkerRequest,
  options: ParseRunOptions,
  secrets: Array<string | undefined>
): Promise<IVMGraph> {
  return new Promise<IVMGraph>((resolve, reject) => {
    const { timeoutMs, signal } = options
    if (signal?.aborted) {
      reject(abortReason(signal))
      return
    }
    const worker = options.worker ?? resolveWorker()
    const child = fork(worker.script, [], {
      execArgv: worker.execArgv,
      serialization: 'advanced',
      // Its own process group, so a timeout or shutdown can end git and anything else it started.
      // The API ends it itself on Ctrl-C and shutdown (killActiveParsers), since a terminal's
      // Ctrl-C no longer reaches it.
      detached: true,
      // Parser metrics and traces are not wired to the API's exporters from a child process;
      // starting a second exporter in it would also fight for the same port.
      env: { ...process.env, OTEL_ENABLED: 'false' },
    })
    activeChildren.add(child)

    let settled = false
    const finish = (action: () => void): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      activeChildren.delete(child)
      // End the child and anything it started (git), whatever the outcome, and only report once
      // it is gone, so the caller removes the clone folder after nothing can write to it
      killTree(child)
      const gone = new Promise<void>((done) => {
        if (child.exitCode !== null || child.signalCode !== null) return done()
        child.once('exit', () => done())
        setTimeout(done, 2000).unref()
      })
      void gone.then(action)
    }

    const timer = setTimeout(() => {
      finish(() => reject(new ParseTimeoutError(timeoutMs)))
    }, timeoutMs)

    signal?.addEventListener('abort', () => finish(() => reject(abortReason(signal))), {
      once: true,
    })

    child.once('message', (message: ParseWorkerReply) => {
      if (message.type === 'result') {
        finish(() => resolve(message.ivm))
      } else {
        finish(() => reject(new Error(redactSecrets(message.message, secrets))))
      }
    })

    child.once('error', (error) => {
      finish(() =>
        reject(new Error(`Could not start the parser: ${redactSecrets(error.message, secrets)}`))
      )
    })

    // The channel closes after every message the child sent has been delivered, so a close
    // with nothing settled means the child died without answering (crash, out of memory, kill)
    child.once('disconnect', () => {
      const explain = (): string =>
        child.signalCode !== null
          ? `signal ${child.signalCode}`
          : child.exitCode !== null
            ? `exit code ${child.exitCode}`
            : 'no reply'
      const fail = (): void =>
        finish(() => reject(new Error(`The parser stopped unexpectedly (${explain()})`)))

      // The exit status can arrive just after the channel closes
      if (child.exitCode !== null || child.signalCode !== null) {
        fail()
      } else {
        const wait = setTimeout(fail, 500)
        child.once('exit', () => {
          clearTimeout(wait)
          fail()
        })
      }
    })

    child.send(request)
  })
}
