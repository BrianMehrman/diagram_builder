/**
 * Import source policy
 *
 * Decides which Git URLs and local folders an import may read. A logged-in user can ask the API
 * to clone a URL or read a folder, so both are limited to what the deployment allows:
 * - Git: HTTPS on an allowed host (ALLOWED_GIT_HOSTS), no embedded credentials, no SSH
 * - Local: inside one of LOCAL_IMPORT_ROOTS, compared after resolving symbolic links, on path
 *   boundaries. With no roots set, production allows no local imports; development and test
 *   keep allowing any folder.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import {
  parseAllowedGitHosts,
  validateBranchName,
  validateRepositoryUrl,
} from '@diagram-builder/parser'
import { ValidationError } from '../errors'
import { createModuleLogger } from '../logger'
import type { CreateCodebaseInput } from '../types/codebase'

const log = createModuleLogger('import-source')

export interface ImportSourcePolicy {
  allowedGitHosts: string[]
  /** Folders local imports may read. Empty: see `allowAnyLocalFolder` */
  localRoots: string[]
  /** True when no roots are set outside production, which keeps today's behaviour */
  allowAnyLocalFolder: boolean
}

export interface ValidatedImportSource {
  /** What to store and show: the sanitized URL, or the folder as the user gave it */
  source: string
  /** What to read: the URL, or the folder with symbolic links resolved */
  location: string
}

/** Splits a comma-separated list of folders */
export function parseLocalImportRoots(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => path.resolve(entry))
}

export function buildImportSourcePolicy(settings: {
  ALLOWED_GIT_HOSTS?: string | undefined
  LOCAL_IMPORT_ROOTS?: string | undefined
  NODE_ENV: string
}): ImportSourcePolicy {
  const localRoots = parseLocalImportRoots(settings.LOCAL_IMPORT_ROOTS)
  return {
    allowedGitHosts: parseAllowedGitHosts(settings.ALLOWED_GIT_HOSTS),
    localRoots,
    allowAnyLocalFolder: localRoots.length === 0 && settings.NODE_ENV !== 'production',
  }
}

/**
 * Whether `candidate` is `root` or inside it. Compares whole path segments, so `/a/b` does not
 * contain `/a/bc`.
 */
export function isInsideRoot(candidate: string, root: string): boolean {
  const relative = path.relative(root, candidate)
  return (
    relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  )
}

async function realpathOrNull(target: string): Promise<string | null> {
  try {
    return await fs.realpath(target)
  } catch {
    return null
  }
}

async function validateLocalFolder(
  source: string,
  policy: ImportSourcePolicy
): Promise<ValidatedImportSource> {
  if (policy.allowAnyLocalFolder) {
    return { source, location: source }
  }

  if (policy.localRoots.length === 0) {
    throw new ValidationError(
      'Local imports are not allowed',
      'This server has no local import folders configured. Import a Git repository instead, or set LOCAL_IMPORT_ROOTS.'
    )
  }

  const denied = new ValidationError(
    'Folder not allowed',
    'The folder does not exist or is not inside an allowed import folder'
  )

  const real = await realpathOrNull(path.resolve(source))
  if (real === null) {
    throw denied
  }

  for (const root of policy.localRoots) {
    const realRoot = await realpathOrNull(root)
    if (realRoot !== null && isInsideRoot(real, realRoot)) {
      return { source, location: real }
    }
  }

  log.warn('local import outside allowed folders', { source })
  throw denied
}

/**
 * Checks an import request against the policy.
 *
 * @throws ValidationError (400, RFC 7807) when the source is not allowed
 */
export async function validateImportSource(
  input: CreateCodebaseInput,
  policy: ImportSourcePolicy
): Promise<ValidatedImportSource> {
  if (input.branch) {
    const branchError = validateBranchName(input.branch)
    if (branchError) {
      throw new ValidationError('Invalid branch', branchError)
    }
  }

  if (input.type === 'local') {
    return validateLocalFolder(input.source, policy)
  }

  if (input.credentials?.sshKeyPath || input.credentials?.type === 'ssh') {
    throw new ValidationError(
      'SSH is not supported',
      'Import over HTTPS, with an access token if the repository is private'
    )
  }

  const result = validateRepositoryUrl(input.source, { allowedHosts: policy.allowedGitHosts })
  if (!result.isValid || !result.sanitizedUrl) {
    throw new ValidationError('Repository URL not allowed', result.error ?? 'Invalid URL')
  }
  return { source: result.sanitizedUrl, location: result.sanitizedUrl }
}
