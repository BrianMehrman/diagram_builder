import fs from 'node:fs/promises'
import path from 'node:path'
import { CliError } from './errors.js'
import { renderGraph, resolveFormat } from './formats.js'
import type { FormatName, RenderOptions } from './formats.js'

export interface ParseOptions {
  /** Where to write the result */
  output: string
  /** Overrides the format that the output extension implies */
  format?: string | undefined
  /** Branch to clone (Git URLs) */
  branch?: string | undefined
  /** Show the parser's own log lines */
  verbose?: boolean | undefined
}

export interface ParseDependencies extends RenderOptions {
  /** Environment to read the host allow-list and the access token from */
  env?: Record<string, string | undefined>
}

export interface ParseSummary {
  output: string
  format: FormatName
  files: number
  nodes: number
  edges: number
  bytes: number
}

/** Environment variable holding the access token for private Git repositories */
export const TOKEN_ENV = 'DIAGRAM_BUILDER_GIT_TOKEN'

const GIT_URL = /^(https?:\/\/|ssh:\/\/|git@)/i

/**
 * Parses a folder or Git repository and writes the graph, or an export of it.
 *
 * Anything that goes wrong is thrown as a CliError with a short message. The output file is
 * written only when everything else succeeded: the result goes to a temporary file next to
 * it and is renamed into place, so a failure never leaves a partial file or replaces a good one.
 */
export async function runParse(
  source: string,
  options: ParseOptions,
  deps: ParseDependencies = {}
): Promise<ParseSummary> {
  const env = deps.env ?? process.env
  const token = env[TOKEN_ENV]
  const secrets = [token]

  try {
    // A command-line run must not open a metrics port or send traces, whatever the environment says
    process.env['OTEL_ENABLED'] = 'false'
    const parser = await import('@diagram-builder/parser')
    parser.setParserLogSilent(!options.verbose)

    const format = resolveFormat(options.output, options.format)
    const output = path.resolve(options.output)
    await checkOutput(output)
    const repository = await resolveSource(parser, source, options.branch, env, token)

    const graph = await parser.runParserPipeline(repository.config, { name: repository.name })

    const files = graph.nodes.filter((node) => node.type === 'file').length
    if (files === 0) {
      throw new CliError(`No TypeScript or JavaScript files found in ${source}`)
    }

    const content = await renderGraph(format, graph, deps)
    const bytes = await writeAtomically(output, content)
    return {
      output: options.output,
      format,
      files,
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      bytes,
    }
  } catch (error) {
    throw toCliError(error, secrets)
  }
}

interface ResolvedSource {
  config: { path: string } | { url: string; branch?: string; auth?: { token: string } }
  name: string
}

async function resolveSource(
  parser: typeof import('@diagram-builder/parser'),
  source: string,
  branch: string | undefined,
  env: Record<string, string | undefined>,
  token: string | undefined
): Promise<ResolvedSource> {
  if (!GIT_URL.test(source)) {
    const folder = path.resolve(source)
    const stat = await fs.stat(folder).catch(() => null)
    if (!stat) throw new CliError(`Folder not found: ${source}`)
    if (!stat.isDirectory()) throw new CliError(`${source} is not a folder`)
    return { config: { path: folder }, name: path.basename(folder) }
  }

  const { validateRepositoryUrl, validateBranchName, parseAllowedGitHosts } = parser
  const checked = validateRepositoryUrl(source, {
    allowedHosts: parseAllowedGitHosts(env['ALLOWED_GIT_HOSTS']),
  })
  if (!checked.isValid || !checked.sanitizedUrl) {
    throw new CliError(`Repository URL not allowed: ${checked.error ?? 'invalid URL'}`)
  }
  if (branch !== undefined) {
    const problem = validateBranchName(branch)
    if (problem) throw new CliError(`Invalid branch name: ${problem}`)
  }
  const url = checked.sanitizedUrl
  return {
    config: {
      url,
      ...(branch !== undefined && { branch }),
      ...(token && { auth: { token } }),
    },
    name: path.basename(new URL(url).pathname).replace(/\.git$/, '') || 'repository',
  }
}

/** Fails early when the output cannot be written, before any work is done */
async function checkOutput(output: string): Promise<void> {
  const folder = path.dirname(output)
  const folderStat = await fs.stat(folder).catch(() => null)
  if (!folderStat?.isDirectory()) {
    throw new CliError(`The folder ${folder} does not exist`)
  }
  const existing = await fs.stat(output).catch(() => null)
  if (existing?.isDirectory()) {
    throw new CliError(`${output} is a folder; give a file name`)
  }
  try {
    await fs.access(folder, fs.constants.W_OK)
  } catch {
    throw new CliError(`Cannot write to ${folder}`)
  }
}

async function writeAtomically(output: string, content: string | Buffer): Promise<number> {
  const temporary = path.join(
    path.dirname(output),
    `.${path.basename(output)}.${process.pid}.${Date.now()}.tmp`
  )
  try {
    await fs.writeFile(temporary, content)
    await fs.rename(temporary, output)
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => undefined)
    throw new CliError(
      `Cannot write ${output}: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  return typeof content === 'string' ? Buffer.byteLength(content) : content.length
}

/** A short message with every secret removed; never a stack trace */
export function toCliError(error: unknown, secrets: (string | undefined)[]): CliError {
  const message = error instanceof Error ? error.message : String(error)
  const known = secrets.filter((s): s is string => typeof s === 'string' && s.length > 0)
  const clean = shorten(known.reduce((text, secret) => text.split(secret).join('***'), message))
  return error instanceof CliError && clean === message ? error : new CliError(clean)
}

/** One line: git's progress chatter is dropped and line breaks become spaces */
function shorten(message: string): string {
  return message
    .replace(/Cloning into '[^']*'\.\.\.\s*/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ')
}
