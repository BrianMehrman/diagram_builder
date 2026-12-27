import type { Tree, SyntaxNode } from 'tree-sitter'
import { measureRange } from './complexity'

type Range = ReturnType<typeof measureRange>

export interface InterfaceDefinition extends Range {
  name: string
  methods: string[]
  properties: string[]
}

export interface EnumDefinition extends Range {
  name: string
  members: string[]
}

export interface VariableDefinition extends Range {
  name: string
  kind: 'const' | 'let' | 'var'
  /** The value is written as a function: `const run = () => {}` */
  holdsFunction: boolean
}

export interface TopLevelDeclarations {
  interfaces: InterfaceDefinition[]
  enums: EnumDefinition[]
  variables: VariableDefinition[]
}

const FUNCTION_VALUES = new Set([
  'arrow_function',
  'function',
  'function_expression',
  'generator_function',
])

/**
 * The declaration a statement makes, without the `export` and `declare` around it
 */
export function unwrapDeclaration(statement: SyntaxNode): SyntaxNode {
  if (statement.type === 'export_statement') {
    const declaration = statement.childForFieldName('declaration')
    return declaration ? unwrapDeclaration(declaration) : statement
  }
  if (statement.type === 'ambient_declaration') {
    const declaration = statement.namedChildren.find((child) => child.type !== 'comment')
    return declaration ? unwrapDeclaration(declaration) : statement
  }
  return statement
}

/** The names a variable declaration creates: several for `const { a, b: [c] } = x` */
export function boundNames(pattern: SyntaxNode | null): string[] {
  if (!pattern) return []
  switch (pattern.type) {
    case 'identifier':
    case 'shorthand_property_identifier_pattern':
      return [pattern.text]
    case 'pair_pattern':
      return boundNames(pattern.childForFieldName('value'))
    case 'assignment_pattern':
    case 'object_assignment_pattern':
      return boundNames(pattern.childForFieldName('left'))
    case 'object_pattern':
    case 'array_pattern':
    case 'rest_pattern':
      return pattern.namedChildren.flatMap(boundNames)
    default:
      return []
  }
}

/**
 * Extracts the interfaces, enums and variables at the top level of a file. Declarations inside
 * functions, blocks and namespaces are left out.
 */
export function extractTopLevelDeclarations(tree: Tree): TopLevelDeclarations {
  // By name: an interface can be declared in parts, and `var` can be repeated
  const interfaces = new Map<string, InterfaceDefinition>()
  const enums = new Map<string, EnumDefinition>()
  const variables = new Map<string, VariableDefinition>()

  // Unsupported languages have an empty tree
  for (const statement of tree?.rootNode?.namedChildren ?? []) {
    const node = unwrapDeclaration(statement)
    const name = node.childForFieldName('name')?.text

    if (node.type === 'interface_declaration' && name) {
      const body = node.childForFieldName('body')
      const known = interfaces.get(name) ?? {
        name,
        methods: [],
        properties: [],
        ...measureRange(node),
      }
      known.methods.push(...memberNames(body, 'method_signature'))
      known.properties.push(...memberNames(body, 'property_signature'))
      interfaces.set(name, known)
    } else if (node.type === 'enum_declaration' && name) {
      const members = (node.childForFieldName('body')?.namedChildren ?? [])
        .filter((member) => member.type !== 'comment')
        .map((member) => member.childForFieldName('name')?.text ?? member.text)
      enums.set(name, { name, members, ...measureRange(node) })
    } else if (node.type === 'lexical_declaration' || node.type === 'variable_declaration') {
      const kind = node.child(0)?.text
      for (const declarator of node.namedChildren) {
        if (declarator.type !== 'variable_declarator') continue
        const value = declarator.childForFieldName('value')
        // `const fs = require('fs')` is an import
        if (value && isRequireCall(value)) continue
        for (const variable of boundNames(declarator.childForFieldName('name'))) {
          if (variables.has(variable)) continue
          variables.set(variable, {
            name: variable,
            kind: kind === 'const' || kind === 'let' ? kind : 'var',
            holdsFunction: value !== null && FUNCTION_VALUES.has(value.type),
            ...measureRange(declarator),
          })
        }
      }
    }
  }

  return {
    interfaces: [...interfaces.values()],
    enums: [...enums.values()],
    variables: [...variables.values()],
  }
}

function memberNames(body: SyntaxNode | null, type: string): string[] {
  return (body?.namedChildren ?? [])
    .filter((member) => member.type === type)
    .flatMap((member) => member.childForFieldName('name')?.text ?? [])
}

function isRequireCall(value: SyntaxNode): boolean {
  return value.type === 'call_expression' && value.childForFieldName('function')?.text === 'require'
}
