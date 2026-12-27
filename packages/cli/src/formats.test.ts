import { describe, it, expect } from 'vitest'
import { buildGraph } from '@diagram-builder/core'
import { CliError } from './errors.js'
import { FORMAT_NAMES, renderGraph, resolveFormat } from './formats.js'

const graph = buildGraph({
  nodes: [
    { id: 'file:a', type: 'file', metadata: { label: 'a.ts', path: '/r/a.ts' } },
    { id: 'file:b', type: 'file', metadata: { label: 'b.ts', path: '/r/b.ts' } },
  ],
  edges: [{ source: 'file:a', target: 'file:b', type: 'imports' }],
  metadata: { name: 'demo', rootPath: '/r', languages: ['typescript'] },
})

describe('resolveFormat', () => {
  it.each([
    ['out.json', 'json'],
    ['out.puml', 'plantuml'],
    ['out.plantuml', 'plantuml'],
    ['out.mmd', 'mermaid'],
    ['out.mermaid', 'mermaid'],
    ['out.drawio', 'drawio'],
    ['out.gltf', 'gltf'],
    ['out.svg', 'svg'],
    ['OUT.PNG', 'png'],
  ])('takes the format of %s from its extension', (output, expected) => {
    expect(resolveFormat(output)).toBe(expected)
  })

  it('lets --format win over the extension', () => {
    expect(resolveFormat('out.json', 'mermaid')).toBe('mermaid')
    expect(resolveFormat('out.txt', 'svg')).toBe('svg')
  })

  it('is case-insensitive about --format', () => {
    expect(resolveFormat('out.txt', 'SVG')).toBe('svg')
  })

  it('rejects an unknown --format and lists the choices', () => {
    expect(() => resolveFormat('out.json', 'pdf')).toThrow(CliError)
    expect(() => resolveFormat('out.json', 'pdf')).toThrow(
      new RegExp(`"pdf".*${FORMAT_NAMES.join(', ')}`)
    )
  })

  it('rejects an unknown extension and lists the choices', () => {
    expect(() => resolveFormat('out.xyz')).toThrow(/out\.xyz.*--format.*json, plantuml/s)
    expect(() => resolveFormat('noextension')).toThrow(/--format/)
  })
})

describe('renderGraph', () => {
  it('writes the graph itself as JSON', async () => {
    const out = await renderGraph('json', graph)
    expect(JSON.parse(String(out)).nodes).toHaveLength(2)
  })

  it.each([
    ['plantuml', '@startuml'],
    ['mermaid', 'flowchart'],
    ['drawio', '<mxfile'],
    ['svg', '<svg'],
    ['gltf', '"asset"'],
  ] as const)('renders %s', async (format, marker) => {
    const out = await renderGraph(format, graph)
    expect(String(out)).toContain(marker)
  })

  it('renders PNG bytes with the browser it is given', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const calls: string[] = []
    const puppeteer = {
      launch: () => {
        calls.push('launch')
        return Promise.resolve({
          newPage: () =>
            Promise.resolve({
              setViewport: () => Promise.resolve(),
              setContent: () => Promise.resolve(),
              screenshot: () => Promise.resolve(new Uint8Array(png)),
              close: () => Promise.resolve(),
            }),
          close: () => {
            calls.push('close')
            return Promise.resolve()
          },
        })
      },
    }

    const out = await renderGraph('png', graph, { loadPuppeteer: () => Promise.resolve(puppeteer) })

    expect(Buffer.isBuffer(out)).toBe(true)
    expect((out as Buffer).subarray(0, 4)).toEqual(png.subarray(0, 4))
    expect(calls).toEqual(['launch', 'close'])
  })

  it('says how to get PNG output when puppeteer is not installed', async () => {
    await expect(
      renderGraph('png', graph, { loadPuppeteer: () => Promise.resolve(null) })
    ).rejects.toThrow(/puppeteer/)
  })
})
