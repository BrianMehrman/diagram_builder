import type { SyntaxNode } from 'tree-sitter'

/** Source range (1-based, inclusive) and cyclomatic complexity of a code element */
export interface ElementMetrics {
  startLine: number
  endLine: number
  loc: number
  complexity: number
}

/**
 * Measure a single function or method node
 */
export function measureFunction(node: SyntaxNode): ElementMetrics {
  return { ...measureRange(node), complexity: calculateComplexityForFunction(node) }
}

/**
 * Source range of a node
 */
export function measureRange(node: SyntaxNode): Omit<ElementMetrics, 'complexity'> {
  const startLine = node.startPosition.row + 1
  const endLine = node.endPosition.row + 1
  return { startLine, endLine, loc: endLine - startLine + 1 }
}

/**
 * Calculate cyclomatic complexity for a single function
 * Complexity = number of decision points + 1
 * Decision points: if, else if, while, for, case, &&, ||, ?, catch
 */
export function calculateComplexityForFunction(node: SyntaxNode): number {
  let complexity = 1 // Base complexity

  function countDecisionPoints(n: SyntaxNode): void {
    // Count decision points
    switch (n.type) {
      case 'if_statement':
        complexity++
        break
      case 'else_clause':
        // Only count else if, not plain else
        if (n.children.some((c) => c.type === 'if_statement')) {
          complexity++
        }
        break
      case 'while_statement':
      case 'for_statement':
      case 'for_in_statement':
      case 'do_statement':
        complexity++
        break
      case 'case':
      case 'switch_case':
        complexity++
        break
      case 'catch_clause':
        complexity++
        break
      case 'ternary_expression':
      case 'conditional_expression':
        complexity++
        break
      case 'binary_expression':
        // Count logical operators (&& and ||)
        if (n.children.some((c) => c.text === '&&' || c.text === '||')) {
          complexity++
        }
        break
    }

    // Recurse through children
    for (let i = 0; i < n.childCount; i++) {
      const child = n.child(i)
      if (child) {
        countDecisionPoints(child)
      }
    }
  }

  countDecisionPoints(node)
  return complexity
}
