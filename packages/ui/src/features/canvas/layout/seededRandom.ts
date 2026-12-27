/**
 * Repeatable random numbers
 *
 * For anything that should look random but be the same every time, such as the shape of a tree.
 * Use a key without the import folder in it (`relativeId`), or a Git import looks different
 * every time.
 */

/** A function that gives numbers in [0, 1), always the same ones for the same key */
export function seededRandom(key: string): () => number {
  // FNV-1a turns the key into a number; mulberry32 makes the sequence
  let state = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    state = Math.imul(state ^ key.charCodeAt(i), 0x01000193)
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}
