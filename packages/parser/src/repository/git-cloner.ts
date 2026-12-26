import { simpleGit } from 'simple-git'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { redactError, redactSecrets } from '../security/redact'
import { validateBranchName } from '../security/url-validator'

/**
 * Git settings applied to every clone:
 * - redirects are not followed, so an allowed host cannot send git to another one
 * - the `ext` transport (runs a command) and the `file` transport (reads local paths) are off
 */
export function hardenedGitConfig(): string[] {
  return ['http.followRedirects=false', 'protocol.ext.allow=never', 'protocol.file.allow=never']
}

/** simple-git refuses `protocol.*` settings unless told they come from us and not from a caller */
export function gitOptions(): {
  config: string[]
  allowConfig: string[]
  unsafe: { allowUnsafeProtocolOverride: true }
} {
  return {
    config: hardenedGitConfig(),
    // Ours, so simple-git need not warn that they are not on its list of known-safe keys
    allowConfig: ['http.followRedirects'],
    unsafe: { allowUnsafeProtocolOverride: true },
  }
}

/**
 * Options for cloning a repository
 */
export interface CloneOptions {
  /** Branch name to clone */
  branch?: string
  /** Target directory (defaults to temp directory) */
  targetDir?: string
  /** Clone depth (1 for shallow clone) */
  depth?: number
  /**
   * Keep this many days of history, without file contents (a blobless clone), so churn can be
   * counted. Used instead of `depth`. If the server cannot do it, the clone is retried at depth 1.
   */
  historyDays?: number
  /** Authentication configuration */
  auth?: {
    /** OAuth token */
    token?: string
    /** SSH key path */
    sshKeyPath?: string
  }
}

/**
 * Clones a Git repository to a local directory
 *
 * @param url - Repository URL (HTTPS or SSH)
 * @param options - Clone options
 * @returns Absolute path to cloned repository
 */
export async function cloneRepository(url: string, options: CloneOptions = {}): Promise<string> {
  const targetPath = options.targetDir || generateTempPath()
  const depth = options.depth ?? 1 // Default to shallow clone
  const secrets = [options.auth?.token]

  if (options.branch) {
    const branchError = validateBranchName(options.branch)
    if (branchError) {
      throw new Error(`Invalid branch name: ${branchError}`)
    }
  }

  if (url.startsWith('-')) {
    throw new Error('Invalid repository URL: must not start with "-"')
  }

  // Only remove what this call created: a clone into an existing directory must not delete it
  const existedBefore = await fs.stat(targetPath).then(
    () => true,
    () => false
  )

  const git = simpleGit(gitOptions())

  const withHistory = (options.historyDays ?? 0) > 0 && options.depth === undefined

  // Build clone options
  const cloneArgs: string[] = []

  if (options.branch) {
    cloneArgs.push('--branch', options.branch)
  }

  if (withHistory) {
    const since = new Date(Date.now() - (options.historyDays ?? 0) * 86400_000).toISOString()
    cloneArgs.push('--filter=blob:none', `--shallow-since=${since}`, '--no-tags')
  } else if (depth > 0) {
    cloneArgs.push('--depth', depth.toString())
  }

  // Handle authentication if provided
  let authUrl = url
  if (options.auth?.token && url.startsWith('https://')) {
    // Insert token into HTTPS URL
    authUrl = insertTokenIntoUrl(url, options.auth.token)
  }

  try {
    try {
      await git.clone(authUrl, targetPath, cloneArgs)
    } catch (error) {
      // The server may not offer partial clones, or have no commit in the window
      if (!withHistory || !/shallow|filter|no commits selected/i.test(String(error))) throw error
      await fs.rm(targetPath, { recursive: true, force: true }).catch(() => undefined)
      const plain = cloneArgs.filter(
        (arg) =>
          !arg.startsWith('--filter') && !arg.startsWith('--shallow-since') && arg !== '--no-tags'
      )
      await git.clone(authUrl, targetPath, [...plain, '--depth', '1'])
    }
    if (authUrl !== url) {
      // The clone remembers the URL it came from, token included
      await simpleGit(targetPath, gitOptions()).remote(['set-url', 'origin', url])
    }
    return targetPath
  } catch (error) {
    // Do not leave a partial clone behind, and never let the token out in the message
    if (!existedBefore) {
      await fs.rm(targetPath, { recursive: true, force: true }).catch(() => undefined)
    }
    throw new Error(
      `Failed to clone repository ${redactSecrets(url, secrets)}: ${redactError(error, secrets)}`
    )
  }
}

/**
 * Lists remote branches for a repository
 *
 * @param url - Repository URL
 * @returns Array of branch names
 */
export async function listRemoteBranches(url: string): Promise<string[]> {
  const git = simpleGit(gitOptions())

  try {
    const result = await git.listRemote(['--heads', url])

    // Parse the output to extract branch names
    // Format: <hash>\trefs/heads/<branch-name>
    const lines = result.split('\n').filter((line) => line.trim())
    const branches = lines
      .map((line) => {
        const match = line.match(/refs\/heads\/(.+)$/)
        return match ? match[1] : null
      })
      .filter((branch): branch is string => branch !== null)

    return branches
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Failed to list remote branches for ${redactSecrets(url)}: ${redactSecrets(message)}`
    )
  }
}

/**
 * Clones a repository at a specific commit SHA
 *
 * @param url - Repository URL
 * @param commitSha - Commit SHA
 * @param targetDir - Target directory
 * @returns Absolute path to cloned repository
 */
export async function cloneAtCommit(
  url: string,
  commitSha: string,
  targetDir?: string
): Promise<string> {
  const targetPath = targetDir || generateTempPath()

  const git = simpleGit(gitOptions())

  try {
    // Clone without checking out
    await git.clone(url, targetPath, ['--no-checkout'])

    // Checkout specific commit
    const repoGit = simpleGit(targetPath)
    await repoGit.checkout(commitSha)

    return targetPath
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to clone repository at commit ${commitSha}: ${redactSecrets(message)}`)
  }
}

/**
 * Clones a repository at a specific tag
 *
 * @param url - Repository URL
 * @param tag - Tag name
 * @param targetDir - Target directory
 * @returns Absolute path to cloned repository
 */
export async function cloneAtTag(url: string, tag: string, targetDir?: string): Promise<string> {
  const options: CloneOptions = {
    branch: tag,
  }

  if (targetDir) {
    options.targetDir = targetDir
  }

  return cloneRepository(url, options)
}

/**
 * Generates a temporary directory path for cloning
 *
 * @returns Absolute path to temp directory
 */
function generateTempPath(): string {
  const tmpDir = os.tmpdir()
  const timestamp = Date.now()
  const randomSuffix = Math.random().toString(36).substring(2, 8)
  return path.join(tmpDir, `diagram-builder-${timestamp}-${randomSuffix}`)
}

/**
 * Inserts an OAuth token into an HTTPS URL
 *
 * @param url - Original URL
 * @param token - OAuth token
 * @returns URL with token
 */
function insertTokenIntoUrl(url: string, token: string): string {
  // Format: https://token@github.com/user/repo.git
  const urlObj = new globalThis.URL(url)
  urlObj.username = token
  return urlObj.toString()
}
