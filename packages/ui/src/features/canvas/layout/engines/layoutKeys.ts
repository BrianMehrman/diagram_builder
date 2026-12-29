/**
 * Layout keys
 *
 * Node ids and paths contain the folder a repository was imported from, and Git imports use a
 * new folder every time. The layout therefore works with paths relative to the repository.
 */

import type { IVMNode } from '../../../../shared/types'

/** The root with one '/' at its end; empty when there is no root */
const rootPrefix = (rootPath: string | null | undefined): string =>
  rootPath ? `${rootPath.replace(/\/+$/, '')}/` : ''

/** Path below the root; the path itself when it is not below the root */
export function relativePath(path: string, rootPath: string | null | undefined): string {
  const prefix = rootPrefix(rootPath)
  return path.startsWith(prefix) ? path.slice(prefix.length) : path
}

/** A node id without the root in it: 'function:/tmp/x/src/a.ts:run' becomes 'function:src/a.ts:run' */
export function relativeId(id: string, rootPath: string | null | undefined): string {
  const prefix = rootPrefix(rootPath)
  const typeEnd = id.indexOf(':') + 1
  return prefix && id.startsWith(prefix, typeEnd)
    ? id.slice(0, typeEnd) + id.slice(typeEnd + prefix.length)
    : id
}

/** Id of the top folder */
export const TOP_FOLDER = '.'

/** Folder of a relative path */
export function folderOf(relative: string): string {
  const lastSlash = relative.lastIndexOf('/')
  return lastSlash >= 0 ? relative.slice(0, lastSlash) : TOP_FOLDER
}

/** Number of folders in a relative path */
export function depthOf(relative: string): number {
  return relative.split('/').filter(Boolean).length - 1
}

/** Order by character code: the same in every browser and language, unlike `localeCompare` */
export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Relative path of a node; its label when it has no path */
export function nodePath(node: IVMNode, rootPath: string | null | undefined): string {
  return relativePath(node.metadata.path ?? node.metadata.label ?? '', rootPath)
}

/** The nodes sorted by relative path, then by relative id */
export function sortNodesForLayout(
  nodes: IVMNode[],
  rootPath: string | null | undefined
): IVMNode[] {
  return nodes
    .map((node) => ({
      node,
      path: nodePath(node, rootPath),
      id: relativeId(node.id, rootPath),
    }))
    .sort((a, b) => compareKeys(a.path, b.path) || compareKeys(a.id, b.id))
    .map(({ node }) => node)
}

/**
 * Id of the extra district for root files that do not fit the center (14-13). It is a district
 * of its own on the outermost ring, and shows as the root. A file path never has `//` after a
 * dot, so no real folder has this id.
 */
export const ROOT_OVERFLOW = './/overflow'

/** True for the extra districts of the root: the first, and the later ones (`.//overflow2`) */
export const isRootOverflow = (id: string): boolean => id.startsWith(ROOT_OVERFLOW)

/** The id to show and color: an extra district of the root is the root */
export const shownDistrictId = (id: string): string => (isRootOverflow(id) ? TOP_FOLDER : id)
