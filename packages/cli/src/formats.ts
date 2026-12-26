import path from 'node:path'
import {
  PNGExporter,
  createDrawioExporter,
  createGLTFExporter,
  createMermaidExporter,
  createPlantUMLExporter,
  createPuppeteerRenderer,
  createSVGExporter,
} from '@diagram-builder/core'
import type { IVMGraph, PuppeteerModule } from '@diagram-builder/core'
import { CliError } from './errors.js'

export const FORMAT_NAMES = ['json', 'plantuml', 'mermaid', 'drawio', 'gltf', 'svg', 'png'] as const
export type FormatName = (typeof FORMAT_NAMES)[number]

/** File extension (without the dot) to format */
const EXTENSIONS: Record<string, FormatName> = {
  json: 'json',
  puml: 'plantuml',
  plantuml: 'plantuml',
  mmd: 'mermaid',
  mermaid: 'mermaid',
  drawio: 'drawio',
  gltf: 'gltf',
  svg: 'svg',
  png: 'png',
}

function choices(): string {
  return FORMAT_NAMES.join(', ')
}

function isFormatName(value: string): value is FormatName {
  return (FORMAT_NAMES as readonly string[]).includes(value)
}

/** `--format` wins; otherwise the output file's extension decides */
export function resolveFormat(output: string, format?: string): FormatName {
  if (format !== undefined) {
    const name = format.toLowerCase()
    if (!isFormatName(name)) {
      throw new CliError(`Unknown format "${format}". Choose one of: ${choices()}`)
    }
    return name
  }
  const extension = path.extname(output).slice(1).toLowerCase()
  const fromExtension = EXTENSIONS[extension]
  if (!fromExtension) {
    throw new CliError(
      `Cannot tell the format from "${output}". Use --format with one of: ${choices()}`
    )
  }
  return fromExtension
}

export interface RenderOptions {
  /** Finds puppeteer, which PNG output needs; null when it is not installed */
  loadPuppeteer?: () => Promise<PuppeteerModule | null>
}

async function importPuppeteer(): Promise<PuppeteerModule | null> {
  try {
    // Optional: not a dependency of this package, so it is looked up by name at run time
    const name = 'puppeteer'
    const loaded = (await import(name)) as { default?: PuppeteerModule } & PuppeteerModule
    return loaded.default ?? loaded
  } catch {
    return null
  }
}

async function renderPng(graph: IVMGraph, options: RenderOptions): Promise<Buffer> {
  const puppeteer = await (options.loadPuppeteer ?? importPuppeteer)()
  if (!puppeteer) {
    throw new CliError(
      'PNG output needs puppeteer, which is not installed. Run "npm install puppeteer", or write svg instead.'
    )
  }
  const renderer = createPuppeteerRenderer(puppeteer)
  try {
    const result = await new PNGExporter().exportAsync(graph, { renderer })
    if (result.extension !== 'png') {
      throw new CliError('The browser did not produce a PNG image')
    }
    return Buffer.from(String(result.content), 'base64')
  } finally {
    await renderer.cleanup?.()
  }
}

/** Turns a graph into the bytes of the chosen format */
export async function renderGraph(
  format: FormatName,
  graph: IVMGraph,
  options: RenderOptions = {}
): Promise<string | Buffer> {
  switch (format) {
    case 'json':
      return JSON.stringify(graph, null, 2)
    case 'plantuml':
      return createPlantUMLExporter().export(graph).content
    case 'mermaid':
      return createMermaidExporter().export(graph).content
    case 'drawio':
      return createDrawioExporter().export(graph).content
    case 'gltf':
      return createGLTFExporter().export(graph).content
    case 'svg':
      return createSVGExporter().export(graph).content
    case 'png':
      return renderPng(graph, options)
  }
}
