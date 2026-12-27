/**
 * Coupling order
 *
 * Puts files that use each other next to each other in the order in which a folder is laid out.
 */

import type { IVMEdge, IVMGraph } from '../../../../shared/types'
import { compareKeys, nodePath } from './layoutKeys'

/** For each file (relative path), the files it is coupled to and how strongly, in both directions */
export type Coupling = ReadonlyMap<string, ReadonlyMap<string, number>>

/** Passes over a folder; most need two or three */
const MAX_PASSES = 10
/** Above this many files, a file is only compared with the next `NEAR_FILES` */
const COMPARE_ALL_LIMIT = 300
const NEAR_FILES = 50

/** Imports and calls of an edge. The Symbol tier combines all edges between two nodes into one. */
function weightOf(edge: IVMEdge): number {
  const breakdown = edge.metadata?.properties?.breakdown as
    | { imports?: number; calls?: number }
    | undefined
  if (breakdown) return (breakdown.imports ?? 0) + (breakdown.calls ?? 0)
  return edge.type === 'imports' || edge.type === 'calls' ? 1 : 0
}

/** Counts the imports and calls between every two files. A function counts for its file. */
export function buildCoupling(graph: IVMGraph): Coupling {
  const fileOf = new Map(graph.nodes.map((n) => [n.id, nodePath(n, graph.metadata.rootPath)]))
  const coupling = new Map<string, Map<string, number>>()
  const add = (from: string, to: string, weight: number) => {
    const links = coupling.get(from) ?? new Map<string, number>()
    links.set(to, (links.get(to) ?? 0) + weight)
    coupling.set(from, links)
  }

  for (const edge of graph.edges) {
    const source = fileOf.get(edge.source)
    const target = fileOf.get(edge.target)
    const weight = weightOf(edge)
    if (!source || !target || source === target || weight === 0) continue
    add(source, target, weight)
    add(target, source, weight)
  }
  return coupling
}

/**
 * The keys in an order that keeps coupled files close, the same for any input order.
 *
 * Starts with path order and swaps two files whenever that shortens the sum of
 * weight x distance in the order, until nothing improves.
 */
export function orderByCoupling(keys: string[], coupling: Coupling): string[] {
  const order = [...keys].sort(compareKeys)
  const placeOf = new Map(order.map((key, place) => [key, place]))
  /** The linked files of this folder, by number, in path order */
  const links = order.map((key) =>
    [...(coupling.get(key) ?? [])].flatMap(([other, weight]) => {
      const file = placeOf.get(other)
      return file === undefined ? [] : [{ file, weight }]
    })
  )
  // Files are numbered in path order. `files` holds the file at each place, `places` the reverse.
  const files = order.map((_, i) => i)
  const places = [...files]

  /** How much longer the links of `file` get when it moves; `other` takes its place */
  const change = (file: number, from: number, to: number, other: number) => {
    let sum = 0
    for (const link of links[file] ?? []) {
      // The distance between two files that trade places stays the same
      if (link.file === other) continue
      const place = places[link.file] ?? 0
      sum += link.weight * (Math.abs(to - place) - Math.abs(from - place))
    }
    return sum
  }

  const reach = order.length > COMPARE_ALL_LIMIT ? NEAR_FILES : order.length
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let improved = false
    for (let i = 0; i < files.length; i++) {
      for (let j = i + 1; j < Math.min(files.length, i + 1 + reach); j++) {
        const a = files[i] ?? 0
        const b = files[j] ?? 0
        if (change(a, i, j, b) + change(b, j, i, a) >= 0) continue
        files[i] = b
        files[j] = a
        places[a] = j
        places[b] = i
        improved = true
      }
    }
    if (!improved) break
  }
  return files.map((file) => order[file] ?? '')
}
