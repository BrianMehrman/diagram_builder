/**
 * Label font
 *
 * Labels use Noto Sans (SIL Open Font License), served from this app: `public/fonts/noto-sans`.
 *
 * troika-three-text, which draws every label, looks for a fallback font on a CDN
 * (cdn.jsdelivr.net) for each character the label font lacks, and for all characters when no
 * font is given. Characters the font lacks are therefore replaced before they reach it: a
 * Japanese, Chinese, Korean, Arabic or emoji character shows as the replacement character
 * (U+FFFD), and nothing is requested from another site.
 */

import { LABEL_FONT_RANGES } from './labelFontCoverage'

/** Where the label font is served */
export const LABEL_FONT_URL = `${import.meta.env.BASE_URL}fonts/noto-sans/NotoSans-Regular.ttf`

/** Shown in place of a character the label font has no glyph for (the font has this glyph) */
export const REPLACEMENT_CHARACTER = '\uFFFD'

/** Whitespace is spaced by troika itself and never needs a fallback font */
const WHITESPACE = /\s/

function hasGlyph(codePoint: number): boolean {
  let low = 0
  let high = LABEL_FONT_RANGES.length - 1
  while (low <= high) {
    const mid = (low + high) >> 1
    const [first, last] = LABEL_FONT_RANGES[mid] as readonly [number, number]
    if (codePoint < first) high = mid - 1
    else if (codePoint > last) low = mid + 1
    else return true
  }
  return false
}

/** Replace every character the label font cannot draw */
export function toRenderableLabel(text: string): string {
  let result = ''
  for (const char of text) {
    const codePoint = char.codePointAt(0) as number
    result += WHITESPACE.test(char) || hasGlyph(codePoint) ? char : REPLACEMENT_CHARACTER
  }
  return result
}
