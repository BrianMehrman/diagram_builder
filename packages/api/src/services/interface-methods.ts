/**
 * The method names of an interface
 *
 * The parser makes no method nodes for an interface: it keeps the names in the node's metadata,
 * which the storage writes as JSON text. The graph query reads that text for interfaces only.
 */

/** Names in their order (a repeated name is an overload), or undefined when there is no usable list */
export function readInterfaceMethods(stored: unknown): string[] | undefined {
  if (typeof stored !== 'string' || stored === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(stored)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined
  const { properties } = parsed as { properties?: unknown }
  if (typeof properties !== 'object' || properties === null) return undefined
  const { methods } = properties as { methods?: unknown }
  if (!Array.isArray(methods) || methods.length === 0) return undefined
  // One broken item and the list cannot be trusted to be in step with the rooms
  return methods.every((name): name is string => typeof name === 'string' && name !== '')
    ? [...methods]
    : undefined
}
