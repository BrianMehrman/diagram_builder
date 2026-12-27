import { parseContent } from '../parser/file-parser'
import { analyzeContent, type FileAnalysis } from '../analysis/analyzer'
import {
  detectExternalImports,
  extractPackageName,
  type ExternalImportInfo,
} from '../analysis/externalDetector'
import { resolveImports } from './import-resolver'
import { extractFunctionCalls } from './call-extractor'
import { buildCallIndex, findCallerNode, resolveCall } from './call-resolver'
import { extractInheritance } from './inheritance-extractor'
import { buildTypeIndex, findTypeInFile, resolveType } from './type-resolver'
import { DependencyGraph, type DependencyNode, type DependencyEdge } from './dependency-graph'
import type { Language } from '../parser/parser-factory'
import type { PackageInfo } from '../repository/package-info'
import { logger } from '../logger'
import path from 'path'

/**
 * Input for building dependency graph
 */
export interface GraphBuildInput {
  /** Absolute file path */
  filePath: string
  /** File content */
  content: string
  /** Set when the file was not read (for example it is over the size limit); the file is kept without contents */
  skipReason?: string
}

/**
 * Builds a dependency graph from source files
 *
 * @param files - Array of files with content
 * @param packages - What the package.json files say, for the versions of external libraries
 * @returns Dependency graph
 */
export function buildDependencyGraph(
  files: GraphBuildInput[],
  packages?: PackageInfo
): DependencyGraph {
  logger.debug('Building dependency graph', { fileCount: files.length })

  const graph = new DependencyGraph()

  // Map to store file path to file node ID
  const filePathToNodeId = new Map<string, string>()

  // Track files that failed to parse (to skip in second pass)
  const failedFiles = new Set<string>()

  // First pass: Create file nodes and analyze each file
  for (const file of files) {
    const language = detectLanguage(file.filePath)

    let analysis
    try {
      if (file.skipReason) throw new Error(file.skipReason)
      analysis = analyzeContent(file.content, language)
    } catch (err) {
      logger.warn('Failed to analyze file, creating minimal node', {
        filePath: file.filePath,
        language,
        error: (err as Error).message,
      })
      // Track failed file to skip in second pass
      failedFiles.add(file.filePath)
      // Create minimal file node for failed analysis
      const fileNodeId = createNodeId('file', file.filePath)
      filePathToNodeId.set(file.filePath, fileNodeId)
      const fileNode: DependencyNode = {
        id: fileNodeId,
        type: 'file',
        name: path.basename(file.filePath),
        path: file.filePath,
        metadata: {
          language,
          loc: file.content.split('\n').length,
          metrics: {
            loc: file.content.split('\n').length,
            classCount: 0,
            functionCount: 0,
            averageComplexity: 1,
            maxComplexity: 1,
            maxNestingDepth: 0,
          },
          parseError: (err as Error).message,
        },
      }
      graph.addNode(fileNode)
      continue
    }

    // Create file node
    const fileNodeId = createNodeId('file', file.filePath)
    filePathToNodeId.set(file.filePath, fileNodeId)

    const fileNode: DependencyNode = {
      id: fileNodeId,
      type: 'file',
      name: path.basename(file.filePath),
      path: file.filePath,
      metadata: {
        language,
        loc: analysis.metrics.loc,
        complexity: analysis.metrics.maxComplexity,
        metrics: analysis.metrics,
        isExported: analysis.declarations.hasExports,
      },
    }
    graph.addNode(fileNode)

    // Create class nodes and their method children
    for (const classInfo of analysis.classes) {
      const classNodeId = createNodeId('class', `${file.filePath}:${classInfo.name}`)
      const classNode: DependencyNode = {
        id: classNodeId,
        type: 'class',
        name: classInfo.name,
        path: file.filePath,
        metadata: {
          methods: classInfo.methods.map((m) => m.name),
          methodCount: classInfo.methods.length,
          properties: classInfo.properties.map((p) => p.name),
          isAbstract: classInfo.isAbstract,
          isExported: analysis.declarations.exportedNames.has(classInfo.name),
          isDeprecated: analysis.declarations.deprecatedNames.has(classInfo.name),
          ...classInfo.metrics,
        },
      }
      graph.addNode(classNode)

      // Create edge from file to class
      graph.addEdge({
        source: fileNodeId,
        target: classNodeId,
        type: 'exports',
        metadata: {},
      })

      // Create individual method nodes as children of the class
      for (const methodInfo of classInfo.methods) {
        const methodNodeId = createNodeId(
          'method',
          `${file.filePath}:${classInfo.name}.${methodInfo.name}`
        )
        const methodNode: DependencyNode = {
          id: methodNodeId,
          type: 'method',
          name: `${classInfo.name}.${methodInfo.name}`,
          path: file.filePath,
          metadata: {
            visibility: methodInfo.visibility ?? 'public',
            isStatic: methodInfo.isStatic,
            isAsync: methodInfo.isAsync,
            isGenerator: methodInfo.isGenerator,
            isConstructor: methodInfo.name === 'constructor',
            parameters: methodInfo.parameters.length,
            returnType: methodInfo.returnType,
            isDeprecated: analysis.declarations.deprecatedMethods.has(
              `${classInfo.name}.${methodInfo.name}`
            ),
            ...methodInfo.metrics,
          },
        }
        graph.addNode(methodNode)

        // Create containment edge from class to method
        graph.addEdge({
          source: classNodeId,
          target: methodNodeId,
          type: 'contains',
          metadata: {},
        })
      }
    }

    // Create function nodes (only top-level functions)
    for (const functionInfo of analysis.functions.filter((f) => f.isTopLevel)) {
      const functionNodeId = createNodeId('function', `${file.filePath}:${functionInfo.name}`)
      const functionNode: DependencyNode = {
        id: functionNodeId,
        type: 'function',
        name: functionInfo.name,
        path: file.filePath,
        metadata: {
          parameters: functionInfo.parameters.length,
          isAsync: functionInfo.isAsync,
          isGenerator: functionInfo.isGenerator,
          isExported: analysis.declarations.exportedNames.has(functionInfo.name),
          isDeprecated: analysis.declarations.deprecatedNames.has(functionInfo.name),
          ...functionInfo.metrics,
        },
      }
      graph.addNode(functionNode)

      // Create edge from file to function
      graph.addEdge({
        source: fileNodeId,
        target: functionNodeId,
        type: 'exports',
        metadata: {},
      })
    }

    addTopLevelDeclarations(graph, fileNodeId, file.filePath, analysis)
  }

  // Second pass: Create edges for dependencies
  const callIndex = buildCallIndex(graph.getNodes())
  const typeIndex = buildTypeIndex(graph.getNodes())
  const externalImports: ExternalImportInfo[] = []
  const isInRepository = createRepositoryCheck(files, packages)
  for (const file of files) {
    // Skip files that failed to parse in first pass
    if (failedFiles.has(file.filePath)) {
      continue
    }

    const language = detectLanguage(file.filePath)

    let parseResult
    let analysis
    try {
      parseResult = parseContent(file.content, language)
      analysis = analyzeContent(file.content, language)
    } catch (err) {
      logger.warn('Failed to parse file in second pass, skipping edges', {
        filePath: file.filePath,
        language,
        error: (err as Error).message,
      })
      continue
    }

    const fileNodeId = filePathToNodeId.get(file.filePath)

    if (!fileNodeId) continue

    // Create import edges between files
    const resolvedImports = resolveImports(file.filePath, analysis.imports)
    for (const importInfo of resolvedImports) {
      if (!importInfo.isExternal && importInfo.resolvedPath) {
        const targetFileNodeId = filePathToNodeId.get(importInfo.resolvedPath)
        if (targetFileNodeId) {
          const importEdge: DependencyEdge = {
            source: fileNodeId,
            target: targetFileNodeId,
            type: 'imports',
            metadata: {
              importedSymbols: importInfo.importedSymbols,
            },
          }
          graph.addEdge(importEdge)
        }
      } else if (importInfo.isExternal && !isInRepository(importInfo.source)) {
        externalImports.push({ sourceNodeId: fileNodeId, importPath: importInfo.source })
      }
    }

    // Create inheritance edges
    const inheritance = extractInheritance(parseResult.tree)
    for (const relation of inheritance) {
      const childNodeId = findTypeInFile(typeIndex, file.filePath, relation.child, 'class')
      const parentKind =
        relation.type === 'implements' || childNodeId?.startsWith('interface:')
          ? 'interface'
          : 'class'
      const parentNodeId = resolveType(
        relation.parent,
        file.filePath,
        parentKind,
        typeIndex,
        callIndex,
        resolvedImports
      )

      if (childNodeId && parentNodeId) {
        const inheritanceEdge: DependencyEdge = {
          source: childNodeId,
          target: parentNodeId,
          type: relation.type === 'extends' ? 'extends' : 'implements',
          metadata: {},
        }
        graph.addEdge(inheritanceEdge)
      }
    }

    // Create call edges, from the function or method that makes the call (the file for
    // top-level calls). Matches by name alone are kept only when unique, and marked uncertain.
    const calls = extractFunctionCalls(parseResult.tree)
    for (const call of calls) {
      const resolved = resolveCall(call, file.filePath, callIndex, resolvedImports)
      if (!resolved) continue
      graph.addEdge({
        source: findCallerNode(call, file.filePath, callIndex) ?? fileNodeId,
        target: resolved.target,
        type: 'calls',
        metadata: {
          callee: call.callee,
          argumentCount: call.argumentCount,
          line: call.line,
          uncertain: resolved.uncertain,
        },
      })
    }
  }

  const { externalNodes, externalEdges } = detectExternalImports(externalImports, packages)
  externalNodes.forEach((node) => graph.addNode(node))
  externalEdges.forEach((edge) => graph.addEdge(edge))

  logger.debug('Dependency graph built', {
    nodeCount: graph.getNodes().length,
    edgeCount: graph.getEdges().length,
  })

  return graph
}

/**
 * Detects language from file extension
 *
 * @param filePath - File path
 * @returns Language
 */
function detectLanguage(filePath: string): Language {
  const ext = path.extname(filePath)

  // TypeScript/JavaScript
  if (ext === '.tsx') return 'tsx'
  if (ext === '.ts' || ext === '.d.ts') return 'typescript'
  if (ext === '.js' || ext === '.jsx' || ext === '.mjs' || ext === '.cjs') return 'javascript'

  // Python
  if (ext === '.py') return 'python'

  // Java
  if (ext === '.java') return 'java'

  // Go
  if (ext === '.go') return 'go'

  // C/C++
  if (ext === '.c' || ext === '.h') return 'c'
  if (ext === '.cpp' || ext === '.cc' || ext === '.cxx' || ext === '.hpp') return 'cpp'

  // Default to javascript for unknown extensions
  return 'javascript'
}

/**
 * Creates a unique node ID
 *
 * @param type - Node type
 * @param identifier - Unique identifier
 * @returns Node ID
 */
function createNodeId(type: string, identifier: string): string {
  return `${type}:${identifier}`
}

/** Adds the interfaces, enums and variables of a file, with an `exports` edge from the file */
function addTopLevelDeclarations(
  graph: DependencyGraph,
  fileNodeId: string,
  filePath: string,
  { topLevel, declarations }: FileAnalysis
): void {
  const add = (
    type: 'interface' | 'enum' | 'variable',
    name: string,
    metadata: Record<string, unknown>
  ) => {
    const id = createNodeId(type, `${filePath}:${name}`)
    graph.addNode({
      id,
      type,
      name,
      path: filePath,
      metadata: {
        ...metadata,
        isExported: declarations.exportedNames.has(name),
        isDeprecated: declarations.deprecatedNames.has(name),
      },
    })
    graph.addEdge({ source: fileNodeId, target: id, type: 'exports', metadata: {} })
  }

  for (const { name, methods, ...rest } of topLevel.interfaces) {
    add('interface', name, { ...rest, methods, methodCount: methods.length })
  }
  for (const { name, ...rest } of topLevel.enums) add('enum', name, rest)
  for (const { name, holdsFunction, ...rest } of topLevel.variables) {
    // Already there as a function, or as the class it holds
    const isFunction =
      holdsFunction && graph.getNode(createNodeId('function', `${filePath}:${name}`))
    if (isFunction || graph.getNode(createNodeId('class', `${filePath}:${name}`))) continue
    add('variable', name, rest)
  }
}

/**
 * Tells whether an import that looks like a package means code of the repository: one of its own
 * packages, or a path from a base folder (`components/Button` for `src/components/Button.tsx`).
 */
function createRepositoryCheck(
  files: GraphBuildInput[],
  packages: PackageInfo | undefined
): (source: string) => boolean {
  const wanted = new Map<string, boolean>()
  const paths = files.map(({ filePath }) => filePath.replace(/(\/index)?\.[^./]+$/, ''))
  return (source) => {
    if (packages?.ownNames.has(extractPackageName(source))) return true
    if (!source.includes('/') || source.startsWith('@')) return false
    const known = wanted.get(source)
    if (known !== undefined) return known
    const ending = `/${source.replace(/\.[cm]?[jt]sx?$/, '')}`
    const isFile = paths.some((filePath) => filePath.endsWith(ending))
    wanted.set(source, isFile)
    return isFile
  }
}
