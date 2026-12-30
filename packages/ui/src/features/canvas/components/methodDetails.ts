/**
 * What the detail panel says about a method, read once for the method list and the signature.
 * Every field is read defensively: an older import may lack any of them.
 */

import { VISIBILITY_HEX } from '../visibilityPalette'
import type { IVMNode } from '../../../shared/types'

export interface MethodDetails {
  /** The words of the visibility; `undefined` when the node carries none */
  visibility: 'public' | 'protected' | 'private' | undefined
  /** A count above zero, else 0 */
  parameters: number
  returnType: string | undefined
  isStatic: boolean
  isAsync: boolean
  isGenerator: boolean
}

export function methodDetails(node: IVMNode | undefined): MethodDetails {
  const properties = node?.metadata.properties
  const { visibility, parameters, returnType } = properties ?? {}
  return {
    visibility:
      visibility === 'public' || visibility === 'protected' || visibility === 'private'
        ? visibility
        : undefined,
    parameters: typeof parameters === 'number' && parameters > 0 ? parameters : 0,
    returnType: typeof returnType === 'string' && returnType !== '' ? returnType : undefined,
    isStatic: properties?.isStatic === true,
    isAsync: properties?.isAsync === true,
    isGenerator: properties?.isGenerator === true,
  }
}

/** `(1 param)`, `(3 params)`; empty for none */
export const parameterLabel = (count: number): string =>
  count === 0 ? '' : `(${count} ${count === 1 ? 'param' : 'params'})`

/** The tags of a method, in the order of the list */
export function modifierTags(details: MethodDetails): string[] {
  return [
    details.isStatic ? 'static' : undefined,
    details.isAsync ? 'async' : undefined,
    details.isGenerator ? 'gen' : undefined,
  ].filter((tag): tag is string => tag !== undefined)
}

/**
 * The badge of a visibility: the palette colour as the background, with the text colour that
 * reads on it. Contrast of text on background (WCAG): public 7.1:1 and protected 8.2:1 with
 * dark text (#111827), private 4.8:1 with white text (dark text on gray-500 is only 3.7:1).
 */
export const VISIBILITY_BADGE = {
  public: { abbreviation: 'pub', background: VISIBILITY_HEX.public, color: '#111827' },
  protected: { abbreviation: 'pro', background: VISIBILITY_HEX.protected, color: '#111827' },
  private: { abbreviation: 'pri', background: VISIBILITY_HEX.private, color: '#ffffff' },
} as const
