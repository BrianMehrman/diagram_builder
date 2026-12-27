import { describe, expect, it } from 'vitest'
import { readInterfaceMethods } from './interface-methods'

const stored = (methods: unknown) => JSON.stringify({ properties: { methods } })

describe('readInterfaceMethods', () => {
  it('reads the names in their order, with a repeated name (an overload) twice', () => {
    expect(readInterfaceMethods(stored(['area', 'perimeter', 'area']))).toEqual([
      'area',
      'perimeter',
      'area',
    ])
  })

  it('gives no names for stored text that is missing, empty or broken', () => {
    expect(readInterfaceMethods(undefined)).toBeUndefined()
    expect(readInterfaceMethods(null)).toBeUndefined()
    expect(readInterfaceMethods('')).toBeUndefined()
    expect(readInterfaceMethods('{"properties": {')).toBeUndefined()
    expect(readInterfaceMethods('null')).toBeUndefined()
    expect(readInterfaceMethods('42')).toBeUndefined()
  })

  it('gives no names when the property is not a list of text', () => {
    expect(readInterfaceMethods(JSON.stringify({}))).toBeUndefined()
    expect(readInterfaceMethods(JSON.stringify({ properties: null }))).toBeUndefined()
    expect(readInterfaceMethods(stored('area'))).toBeUndefined()
    expect(readInterfaceMethods(stored({ 0: 'area' }))).toBeUndefined()
    expect(readInterfaceMethods(stored([]))).toBeUndefined()
    expect(readInterfaceMethods(stored(['area', 3]))).toBeUndefined()
    expect(readInterfaceMethods(stored(['area', '']))).toBeUndefined()
    expect(readInterfaceMethods(stored([null]))).toBeUndefined()
  })
})
