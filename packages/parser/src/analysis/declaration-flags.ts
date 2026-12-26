import type { Tree, SyntaxNode } from 'tree-sitter'
import { extractExports } from './import-export-extractor'

/** What the source says about a file's declarations, by name */
export interface DeclarationFlags {
  /** Local names of top-level declarations the file exports */
  exportedNames: Set<string>
  /** True when the file has any export statement, including re-exports */
  hasExports: boolean
  /** Names of top-level classes, functions and constants documented `@deprecated` */
  deprecatedNames: Set<string>
  /** Methods documented `@deprecated`, as `Class.method` */
  deprecatedMethods: Set<string>
}

const CLASS_TYPES = new Set(['class_declaration', 'abstract_class_declaration'])
// The tag must start a line of the comment; prose that mentions it does not count

const DEPRECATED_TAG = /(?:^|\n)\s*(?:\/\*+|\*|\/\/+)?\s*@deprecated\b/

/**
 * Reads exports and `@deprecated` comments from a syntax tree.
 *
 * A comment applies to the declaration that directly follows it: the comments
 * immediately before a declaration (or before the `export` that wraps it).
 */
export function extractDeclarationFlags(tree: Tree): DeclarationFlags {
  const flags: DeclarationFlags = {
    exportedNames: new Set(),
    hasExports: false,
    deprecatedNames: new Set(),
    deprecatedMethods: new Set(),
  }
  if (!tree || !tree.rootNode || tree.rootNode.childCount === 0) return flags

  const exports = extractExports(tree)
  flags.hasExports = exports.length > 0
  for (const statement of exports) {
    if (statement.source !== undefined) continue // a re-export names nothing local
    for (const specifier of statement.specifiers) flags.exportedNames.add(specifier.local)
  }

  for (const statement of tree.rootNode.namedChildren) {
    const declaration =
      statement.type === 'export_statement'
        ? (statement.childForFieldName('declaration') ?? statement)
        : statement
    const documented = hasDeprecatedComment(statement)

    if (CLASS_TYPES.has(declaration.type)) {
      const className = declaration.childForFieldName('name')?.text
      if (!className) continue
      if (documented) flags.deprecatedNames.add(className)
      collectDeprecatedMethods(declaration, className, flags)
    } else if (declaration.type === 'function_declaration') {
      const name = declaration.childForFieldName('name')?.text
      if (name && documented) flags.deprecatedNames.add(name)
    } else if (
      declaration.type === 'lexical_declaration' ||
      declaration.type === 'variable_declaration'
    ) {
      if (!documented) continue
      for (const child of declaration.namedChildren) {
        const name = child.type === 'variable_declarator' ? child.childForFieldName('name') : null
        if (name) flags.deprecatedNames.add(name.text)
      }
    }
  }

  return flags
}

function collectDeprecatedMethods(
  classNode: SyntaxNode,
  className: string,
  flags: DeclarationFlags
): void {
  const body = classNode.childForFieldName('body')
  if (!body) return
  for (const member of body.namedChildren) {
    if (member.type !== 'method_definition') continue
    const name = member.childForFieldName('name')?.text
    if (name && hasDeprecatedComment(member)) flags.deprecatedMethods.add(`${className}.${name}`)
  }
}

/** True when the comments directly above the node carry an `@deprecated` tag */
function hasDeprecatedComment(node: SyntaxNode): boolean {
  let previous = node.previousSibling
  while (previous && previous.type === 'comment') {
    if (DEPRECATED_TAG.test(previous.text)) return true
    previous = previous.previousSibling
  }
  return false
}
