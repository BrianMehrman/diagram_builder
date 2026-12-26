import fs from 'fs/promises'
import path from 'path'

/**
 * Adds up the sizes of the files under a folder (symlinks count as themselves, not their
 * targets). Stops as soon as the total passes `limitBytes`, so a huge clone is not walked to
 * the end.
 *
 * @returns The size found: the whole size, or something over the limit once it passed it
 */
export async function directorySizeBytes(folder: string, limitBytes: number): Promise<number> {
  let total = 0
  const pending = [folder]
  while (pending.length > 0 && total <= limitBytes) {
    const current = pending.pop() as string
    const entries = await fs.readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        pending.push(full)
      } else {
        total += (await fs.lstat(full)).size
        if (total > limitBytes) return total
      }
    }
  }
  return total
}

/** Thrown when a cloned repository is larger than MAX_REPO_SIZE_MB */
export class RepositoryTooLargeError extends Error {
  constructor(limitMb: number) {
    super(`Repository is larger than the limit of ${limitMb} MB (MAX_REPO_SIZE_MB)`)
    this.name = 'RepositoryTooLargeError'
  }
}

/** Refuses a clone over the size limit. The limit applies to the whole clone, `.git` included. */
export async function assertRepositorySize(folder: string, limitMb: number): Promise<void> {
  if ((await directorySizeBytes(folder, limitMb * 1024 * 1024)) > limitMb * 1024 * 1024) {
    throw new RepositoryTooLargeError(limitMb)
  }
}
