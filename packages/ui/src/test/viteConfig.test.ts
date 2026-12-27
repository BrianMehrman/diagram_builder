import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

describe('vite production build config', () => {
  it('does not split vendor code with manualChunks (it produced a blank production page)', () => {
    const file = path.resolve(__dirname, '../../vite.config.ts')
    const source = fs.readFileSync(file, 'utf8')
    expect(source).not.toMatch(/^\s*manualChunks\s*:/m)
  })
})
