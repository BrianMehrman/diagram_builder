/**
 * The icon of a node type, shared by the detail panel and its sections
 */

import type { IVMNode } from '../../../shared/types'

export function getNodeIcon(type: IVMNode['type']): string {
  switch (type) {
    case 'file':
      return '📄'
    case 'class':
      return '🏛️'
    case 'function':
      return '⚡'
    case 'method':
      return '🔧'
    case 'variable':
      return '📦'
    case 'interface':
      return '🔗'
    case 'enum':
      return '📋'
    case 'namespace':
      return '🏗️'
    default:
      return '❓'
  }
}
