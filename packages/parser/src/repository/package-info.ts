import { lstat, readFile } from 'fs/promises'
import path from 'path'
import { z } from 'zod'

/** What the package.json files of a repository say */
export interface PackageInfo {
  /** Names of the packages in the repository itself: importing one is not an external import */
  ownNames: Set<string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

const MAX_BYTES = 1024 * 1024

const versions = z.record(z.string(), z.string()).optional().catch(undefined)
const packageJsonSchema = z.object({
  name: z.string().optional().catch(undefined),
  dependencies: versions,
  devDependencies: versions,
})

/**
 * Reads the package.json files in the folders of the scanned files and the folders above them,
 * up to the root. Files that are missing or damaged are skipped.
 *
 * @param inspect - Gets each file's text before it is used and returns the text to use. It may
 *   throw to stop the run; nothing else here throws.
 */
export async function readPackageInfo(
  root: string,
  files: string[],
  inspect: (file: string, content: string) => string = (_file, content) => content
): Promise<PackageInfo> {
  const folders = new Set([root])
  for (const file of files) {
    let folder = path.dirname(file)
    while (folder.startsWith(root + path.sep) && !folders.has(folder)) {
      folders.add(folder)
      folder = path.dirname(folder)
    }
  }

  const info: PackageInfo = { ownNames: new Set(), dependencies: {}, devDependencies: {} }
  // From the inside out, so that the version in the outermost file counts
  for (const folder of [...folders].sort().reverse()) {
    const file = path.join(folder, 'package.json')
    const text = await readPackageJson(file)
    if (text === null) continue
    const content = parsePackageJson(inspect(file, text))
    if (!content) continue
    if (content.name) info.ownNames.add(content.name)
    Object.assign(info.dependencies, content.dependencies)
    Object.assign(info.devDependencies, content.devDependencies)
  }
  return info
}

async function readPackageJson(file: string): Promise<string | null> {
  try {
    // Not a link: it could lead out of the repository
    const stats = await lstat(file)
    if (!stats.isFile() || stats.size > MAX_BYTES) return null
    return await readFile(file, 'utf-8')
  } catch {
    return null
  }
}

function parsePackageJson(text: string) {
  try {
    return packageJsonSchema.parse(JSON.parse(text))
  } catch {
    return null
  }
}
