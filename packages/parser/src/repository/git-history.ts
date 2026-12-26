import { execFile } from 'child_process'
import fs from 'fs/promises'
import path from 'path'
import { logger } from '../logger'
import { hardenedGitConfig } from './git-cloner'

export interface ChurnOptions {
  /** Only commits from this many days back count. 0 turns history off. */
  windowDays: number
  /** At most this many of the newest commits are read */
  maxCommits?: number
  /** Give up after this long */
  timeoutMs?: number
}

export interface ChurnResult {
  /** Commits that touched each file, keyed by path relative to the folder, with `/` separators */
  counts: Map<string, number>
  /** Commits read */
  commits: number
}

const COMMIT_MARK = '\u0001'
const DEFAULT_MAX_COMMITS = 5000
const DEFAULT_TIMEOUT_MS = 30000
/** One commit says nothing about how often a file changes */
const MIN_COMMITS = 2

/**
 * Counts, per file, the commits that changed it.
 *
 * Returns `null` when there is no usable history: not a Git repository, history turned
 * off, no commits in the window, only one commit, or git failed. That is different from a
 * file with a count of 0, which is a file the history shows as unchanged.
 *
 * The folder may be a subfolder of a repository; only its own files are counted.
 * The oldest commit of a shallow history is skipped: it appears to add every file.
 */
export async function readChurn(
  folder: string,
  options: ChurnOptions
): Promise<ChurnResult | null> {
  if (options.windowDays <= 0) return null

  try {
    const git = (args: string[]) => runGit(folder, args, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

    if ((await git(['rev-parse', '--is-inside-work-tree'])).trim() !== 'true') return null

    const boundaries = await readShallowBoundaries(git, folder)
    const since = new Date(Date.now() - options.windowDays * 86400_000).toISOString()
    const output = await git([
      'log',
      // Rename detection would read file contents, which a blobless clone fetches one by one
      '--no-renames',
      '--name-only',
      `--pretty=format:${COMMIT_MARK}%H`,
      `--max-count=${options.maxCommits ?? DEFAULT_MAX_COMMITS}`,
      `--since=${since}`,
      '--relative',
      '--',
      '.',
    ])

    const counts = new Map<string, number>()
    let commits = 0
    for (const record of output.split(COMMIT_MARK)) {
      if (record.trim() === '') continue
      const [hash = '', ...files] = record.split('\n')
      if (boundaries.has(hash.trim())) continue
      commits++
      for (const file of files) {
        if (file === '') continue
        counts.set(file, (counts.get(file) ?? 0) + 1)
      }
    }

    return commits >= MIN_COMMITS ? { counts, commits } : null
  } catch (error) {
    // No history is a normal answer; an import must not fail because of it
    const message = error instanceof Error ? error.message : String(error)
    if (/not a git repository|does not have any commits/.test(message)) return null
    logger.warn('Could not read change history', {
      category: 'parser',
      error: message,
    })
    return null
  }
}

async function readShallowBoundaries(
  git: (args: string[]) => Promise<string>,
  folder: string
): Promise<Set<string>> {
  const shallowPath = (await git(['rev-parse', '--git-path', 'shallow'])).trim()
  const content = await fs.readFile(path.resolve(folder, shallowPath), 'utf-8').catch(() => '')
  return new Set(content.split('\n').filter((line) => line.trim() !== ''))
}

/**
 * Runs git in a folder with the hardened settings. The repository's own configuration
 * must not run a program, so the settings that can do that are switched off.
 */
function runGit(folder: string, args: string[], timeoutMs: number): Promise<string> {
  const settings = [...hardenedGitConfig(), 'core.fsmonitor=false', 'core.quotePath=false']
  const flags = settings.flatMap((setting) => ['-c', setting])
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      [...flags, ...args],
      {
        cwd: folder,
        timeout: timeoutMs,
        maxBuffer: 256 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat' },
      },
      (error, stdout) => (error ? reject(new Error(error.message)) : resolve(stdout))
    )
  })
}
