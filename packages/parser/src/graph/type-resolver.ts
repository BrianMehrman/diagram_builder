import type { DependencyNode } from './dependency-graph'
import { knownFile, type CallIndex } from './call-resolver'
import type { ResolvedImport } from './import-resolver'

type TypeKind = 'class' | 'interface'

/** Classes and interfaces, indexed for lookup by file and by name */
export interface TypeIndex {
  /** path -> name -> node id per kind. An interface and a class can share a name. */
  byFile: Map<string, Map<string, Partial<Record<TypeKind, string>>>>
  /** name -> files that declare it */
  filesByName: Map<string, Set<string>>
}

export function buildTypeIndex(nodes: DependencyNode[]): TypeIndex {
  const index: TypeIndex = { byFile: new Map(), filesByName: new Map() }
  for (const { id, type, name, path } of nodes) {
    if (type !== 'class' && type !== 'interface') continue
    const inFile = index.byFile.get(path) ?? new Map<string, Partial<Record<TypeKind, string>>>()
    inFile.set(name, { ...inFile.get(name), [type]: id })
    index.byFile.set(path, inFile)
    index.filesByName.set(name, (index.filesByName.get(name) ?? new Set()).add(path))
  }
  return index
}

/** The class or interface with this name in a file; `prefer` decides when it has both */
export function findTypeInFile(
  index: TypeIndex,
  filePath: string,
  name: string,
  prefer: TypeKind
): string | undefined {
  const found = index.byFile.get(filePath)?.get(name)
  return found?.[prefer] ?? found?.class ?? found?.interface
}

/**
 * Finds the class or interface a name stands for in a file: declared there, else imported, else
 * the only one with this name in the repository. Names such as `Props` are declared in many
 * files, so a name alone is not enough when there are several.
 */
export function resolveType(
  name: string,
  filePath: string,
  prefer: TypeKind,
  index: TypeIndex,
  files: CallIndex,
  imports: ResolvedImport[]
): string | undefined {
  const local = findTypeInFile(index, filePath, name, prefer)
  if (local) return local

  for (const { isExternal, resolvedPath, importedSymbols } of imports) {
    const { defaultImport, specifiers } = importedSymbols
    const specifier = specifiers.find((s) => s.local === name)
    if (!specifier && defaultImport !== name) continue
    // Of a library
    if (isExternal || !resolvedPath) return undefined
    const file = knownFile(files, resolvedPath)
    const imported = specifier?.imported ?? name
    const target = file && findTypeInFile(index, file, imported, prefer)
    if (target) return target
    return onlyOne(index, imported, prefer) // passed on by an index file
  }
  return onlyOne(index, name, prefer)
}

function onlyOne(index: TypeIndex, name: string, prefer: TypeKind): string | undefined {
  const [file, ...others] = index.filesByName.get(name) ?? []
  return file && others.length === 0 ? findTypeInFile(index, file, name, prefer) : undefined
}
