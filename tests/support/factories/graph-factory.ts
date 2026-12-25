/**
 * Graph Data Factory
 *
 * Factory functions for generating test graph data (nodes, edges, repositories).
 * Uses @faker-js/faker for dynamic, parallel-safe data generation.
 */

import { faker } from '@faker-js/faker'
import { buildGraph } from '../../../packages/core/src/ivm/builder'
import type { EdgeInput, IVMGraph, NodeInput } from '../../../packages/core/src/ivm/types'

/** Shorthand for a node; everything else gets a realistic default */
export type GraphNodeOverrides = Partial<Pick<NodeInput, 'id' | 'type' | 'parentId'>> & {
  label?: string
  path?: string
}

export type GraphOverrides = {
  nodes?: NodeInput[]
  edges?: EdgeInput[]
  metadata?: Record<string, unknown>
}

export type Repository = {
  id: string
  url: string
  path: string
  branch: string
  status: 'parsing' | 'completed' | 'failed'
  nodeCount: number
  edgeCount: number
  createdAt: Date
}

/**
 * Create a graph node with overrides
 */
export const createGraphNode = (overrides: GraphNodeOverrides = {}): NodeInput => {
  const { id = faker.string.uuid(), type = 'file', parentId } = overrides
  const label = overrides.label ?? `${faker.word.noun()}-${faker.string.alphanumeric(6)}.ts`
  return {
    id,
    type,
    ...(parentId && { parentId }),
    metadata: {
      label,
      path: overrides.path ?? `src/${faker.word.noun()}/${label}`,
      language: 'typescript',
      loc: faker.number.int({ min: 10, max: 500 }),
      complexity: faker.number.int({ min: 1, max: 20 }),
      properties: {},
    },
  }
}

/**
 * Create a graph in the format the API returns, using the app's own builder so the
 * two cannot drift apart. Every third node is a function inside the file before it.
 */
export const createGraph = (
  nodeCount: number = 10,
  edgeCount: number = 5,
  overrides: GraphOverrides = {}
): IVMGraph => {
  const nodes: NodeInput[] = []
  for (let i = 0; i < nodeCount; i++) {
    const file = i % 3 === 2 ? nodes[i - 1] : undefined
    nodes.push(
      file
        ? createGraphNode({
            type: 'function',
            label: faker.word.verb(),
            parentId: file.id,
            path: file.metadata.path,
          })
        : createGraphNode()
    )
  }

  const files = nodes.filter((node) => node.type === 'file')
  const edges: EdgeInput[] = files
    .slice(1, edgeCount + 1)
    .map((file, i) => ({ source: files[i]!.id, target: file.id, type: 'imports' }))

  const graph = buildGraph({
    nodes: overrides.nodes ?? nodes,
    edges: overrides.edges ?? (overrides.nodes ? [] : edges),
    metadata: { name: 'mock-repo', rootPath: '/repos/mock-repo', languages: ['typescript'] },
  })
  return { ...graph, metadata: { ...graph.metadata, ...overrides.metadata } }
}

/**
 * Create a repository with overrides
 */
export const createRepository = (overrides: Partial<Repository> = {}): Repository => ({
  id: faker.string.uuid(),
  url: faker.internet.url({ protocol: 'https' }),
  path: `/repos/${faker.system.directoryPath()}`,
  branch: faker.helpers.arrayElement(['main', 'develop', 'feature/test']),
  status: 'completed',
  nodeCount: faker.number.int({ min: 10, max: 1000 }),
  edgeCount: faker.number.int({ min: 5, max: 500 }),
  createdAt: faker.date.recent(),
  ...overrides,
})

/**
 * Create a repository parse request payload
 */
export const createParseRequest = (overrides: Record<string, string> = {}) => ({
  url: faker.internet.url({ protocol: 'https' }),
  branch: faker.helpers.arrayElement(['main', 'develop']),
  ...overrides,
})
