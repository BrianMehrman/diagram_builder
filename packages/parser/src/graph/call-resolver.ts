import type { DependencyNode } from './dependency-graph'
import type { FunctionCall } from './call-extractor'
import type { ResolvedImport } from './import-resolver'

/** Node types a call can land on */
const CALLABLE_TYPES = new Set(['function', 'class', 'method'])

/** Callable nodes, indexed for lookup by file and by name */
export interface CallIndex {
  /** path -> name -> node ids (names of methods are `Class.method`) */
  byFile: Map<string, Map<string, string[]>>
  /** name -> node ids, functions and classes only */
  byName: Map<string, string[]>
  /** every node id, to check that a caller node exists */
  ids: Set<string>
  /** every file path in the graph */
  files: Set<string>
}

export interface ResolvedCall {
  target: string
  /** True when the target was found by name alone and may be wrong */
  uncertain: boolean
}

export function buildCallIndex(nodes: DependencyNode[]): CallIndex {
  const index: CallIndex = {
    byFile: new Map(),
    byName: new Map(),
    ids: new Set(),
    files: new Set(),
  }
  for (const node of nodes) {
    index.ids.add(node.id)
    if (node.type === 'file' && node.path) index.files.add(node.path)
    if (!CALLABLE_TYPES.has(node.type) || !node.path) continue
    push(index.byFile, node.path, node.name, node.id)
    if (node.type !== 'method') {
      const list = index.byName.get(node.name) ?? []
      list.push(node.id)
      index.byName.set(node.name, list)
    }
  }
  return index
}

function push(
  map: Map<string, Map<string, string[]>>,
  key: string,
  name: string,
  id: string
): void {
  const inner = map.get(key) ?? new Map<string, string[]>()
  const list = inner.get(name) ?? []
  list.push(id)
  inner.set(name, list)
  map.set(key, inner)
}

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']

/**
 * The import resolver guesses an extension from the importing file. Find the file that really
 * exists: the guess, the same name with another extension, or a folder's index file.
 */
export function knownFile(index: CallIndex, resolvedPath: string): string | undefined {
  if (index.files.has(resolvedPath)) return resolvedPath
  const base = resolvedPath.replace(/\.[cm]?[jt]sx?$/, '')
  for (const ext of EXTENSIONS) {
    if (index.files.has(base + ext)) return base + ext
  }
  for (const ext of EXTENSIONS) {
    if (index.files.has(`${base}/index${ext}`)) return `${base}/index${ext}`
  }
  return undefined
}

/** Returns the one node with this name in the file, or undefined when none or several */
function onlyInFile(index: CallIndex, filePath: string, name: string): string | undefined {
  const found = index.byFile.get(filePath)?.get(name)
  return found?.length === 1 ? found[0] : undefined
}

/**
 * Finds the node a call goes to, or nothing when that cannot be told apart.
 *
 * Certain matches: `this.method()` in the same class, a function or class in the same file, a
 * name imported from a file in the repository (aliases included), `Class.method()` and
 * `namespace.fn()` through an import. A name that matches exactly one function or class in the
 * whole repository is kept but marked uncertain. Anything ambiguous, any call on an unknown
 * object (`x.get()`), and any name imported from an outside package is dropped.
 */
export function resolveCall(
  call: FunctionCall,
  filePath: string,
  index: CallIndex,
  imports: ResolvedImport[]
): ResolvedCall | undefined {
  const certain = (target: string | undefined): ResolvedCall | undefined =>
    target ? { target, uncertain: false } : undefined

  if (call.isMemberCall) {
    const receiver = call.receiver
    if (!receiver) return undefined
    if (receiver === 'this') {
      const className = call.enclosing.find((e) => e.kind === 'method')?.className
      return className
        ? certain(onlyInFile(index, filePath, `${className}.${call.callee}`))
        : undefined
    }
    if (receiver.includes('.') || receiver.includes('(')) return undefined
    // Class.method() in this file
    const sameFile = onlyInFile(index, filePath, `${receiver}.${call.callee}`)
    if (sameFile) return certain(sameFile)
    for (const imp of imports) {
      if (imp.isExternal || !imp.resolvedPath) continue
      const { defaultImport, namespaceImport, specifiers } = imp.importedSymbols
      if (namespaceImport === receiver) {
        const file = knownFile(index, imp.resolvedPath)
        return file ? certain(onlyInFile(index, file, call.callee)) : undefined
      }
      const spec = specifiers.find((s) => s.local === receiver)
      const className = spec ? spec.imported : defaultImport === receiver ? receiver : undefined
      if (className) {
        const file = knownFile(index, imp.resolvedPath)
        return file ? certain(onlyInFile(index, file, `${className}.${call.callee}`)) : undefined
      }
    }
    return undefined
  }

  const name = call.callee
  const local = onlyInFile(index, filePath, name)
  if (local) return certain(local)
  if (index.byFile.get(filePath)?.get(name)) return undefined // several in this file

  for (const imp of imports) {
    const { defaultImport, specifiers } = imp.importedSymbols
    const spec = specifiers.find((s) => s.local === name)
    if (!spec && defaultImport !== name) continue
    // Imported from an outside package, or from a file we did not read
    if (imp.isExternal || !imp.resolvedPath) return undefined
    const imported = spec ? spec.imported : name
    const file = knownFile(index, imp.resolvedPath)
    const target = file ? onlyInFile(index, file, imported) : undefined
    if (target) return certain(target)
    break // imported but not found (re-export, default under another name): try by name below
  }

  const candidates = index.byName.get(name)
  if (candidates?.length === 1 && candidates[0]) {
    return { target: candidates[0], uncertain: true }
  }
  return undefined
}

/**
 * Picks the node the call is made from: the nearest enclosing function or method that has a
 * node in the graph, else undefined (the caller then uses the file)
 */
export function findCallerNode(
  call: FunctionCall,
  filePath: string,
  index: CallIndex
): string | undefined {
  for (const element of call.enclosing) {
    const id =
      element.kind === 'method'
        ? `method:${filePath}:${element.className}.${element.name}`
        : `function:${filePath}:${element.name}`
    if (index.ids.has(id)) return id
  }
  return undefined
}
