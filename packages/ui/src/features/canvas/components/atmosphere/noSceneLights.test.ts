/**
 * The atmosphere overlays are drawn once per city, not once per building: they must not add
 * scene lights. Every light costs every lit material a loop in its shader, and changing the
 * number of lights recompiles all of them; a point light per building (coverage lighting did
 * this) made a 1,500-node city unusable. Coverage is drawn by CoverageGlow instead.
 * The browser check is `tests/e2e/coverage-glow.spec.ts`; this one fails at once, without WebGL.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const sources = [
  ...readdirSync(here)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx'))
    .map((f) => join(here, f)),
  join(here, '../../layouts/city/CityAtmosphere.tsx'),
]

describe('atmosphere overlays', () => {
  it.each(sources.map((file) => [file.split('/').slice(-2).join('/'), file]))(
    '%s adds no scene lights',
    (_name, file) => {
      const code = readFileSync(file as string, 'utf8')
        // Comments may talk about lights
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      expect(code).not.toMatch(/pointLight|spotLight|rectAreaLight|hemisphereLight|THREE\.\w*Light/)
    }
  )
})
