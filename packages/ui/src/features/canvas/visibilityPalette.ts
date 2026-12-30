/**
 * One source for the colour of an access modifier: the method list, the floor bands, the rooms
 * and the leaf clusters all take their colours from here. Pure TypeScript, so that any part of
 * the app can import it (Three.js converts the hex where it needs RGB).
 */

export type VisibilityKey =
  | 'public'
  | 'protected'
  | 'private'
  | 'constructor'
  | 'static'
  | 'unknown'

export const VISIBILITY_HEX: Record<VisibilityKey, string> = {
  public: '#60a5fa', // blue-400
  protected: '#f59e0b', // amber-500
  private: '#6b7280', // gray-500
  constructor: '#34d399', // emerald-400
  static: '#a78bfa', // violet-400
  unknown: '#6b7280', // gray-500, no visibility known
}

/** The hex of a key; the `unknown` hex for a missing visibility or a word that is not a key */
export function getVisibilityHex(visibility: string | undefined): string {
  if (visibility === undefined || !Object.hasOwn(VISIBILITY_HEX, visibility)) {
    return VISIBILITY_HEX.unknown
  }
  return VISIBILITY_HEX[visibility as VisibilityKey]
}
