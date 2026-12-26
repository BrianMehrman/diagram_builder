#!/usr/bin/env node
/**
 * CLI Entry Point
 * Command-line interface for diagram-builder
 */

import { Command } from 'commander'
import { logger } from './logger.js'
import { CliError } from './errors.js'
import { FORMAT_NAMES } from './formats.js'
import { runParse, TOKEN_ENV } from './parse-command.js'

const program = new Command()

program
  .name('diagram-builder')
  .description('CLI tool for building code diagrams')
  .version('0.1.0')
  .option('-v, --verbose', 'Show debug logging and, on failure, the stack trace')
  .hook('preAction', (thisCommand) => {
    const opts = thisCommand.opts()
    if (opts['verbose']) {
      logger.level = 'debug'
    }
  })

program
  .command('parse <source>')
  .description('Parse a folder or Git repository and write its graph, or an export of it')
  .requiredOption('-o, --output <file>', 'File to write')
  .option(
    '-f, --format <format>',
    `Output format: ${FORMAT_NAMES.join(', ')} (default: from the file extension)`
  )
  .option('-b, --branch <name>', 'Branch to clone (Git URLs only)')
  .addHelpText(
    'after',
    `
Source: a folder on this machine, or an HTTPS Git URL on an allowed host
  (github.com, gitlab.com and bitbucket.org unless ALLOWED_GIT_HOSTS is set).
  For a private repository, put an access token in ${TOKEN_ENV}.
  PNG output needs puppeteer ("npm install puppeteer").

Examples:
  diagram-builder parse ./my-project -o graph.json
  diagram-builder parse ./my-project -o diagram.svg
  diagram-builder parse https://github.com/developit/mitt.git -o mitt.mmd
  diagram-builder parse ./my-project -o out.txt --format plantuml`
  )
  .action(
    async (
      source: string,
      options: { output: string; format?: string; branch?: string }
    ): Promise<void> => {
      const verbose = program.opts()['verbose'] === true
      const start = Date.now()
      const summary = await runParse(source, { ...options, verbose })
      const kb = (summary.bytes / 1024).toFixed(1)
      process.stdout.write(
        `Wrote ${summary.output} (${summary.format}, ${kb} KB): ` +
          `${summary.files} files, ${summary.nodes} nodes, ${summary.edges} edges ` +
          `in ${((Date.now() - start) / 1000).toFixed(1)}s\n`
      )
    }
  )

program.parseAsync().catch((e: unknown) => {
  const err = e instanceof Error ? e : new Error(String(e))
  console.error(`Error: ${err.message}`)
  if (program.opts()['verbose'] === true && !(err instanceof CliError)) {
    console.error(err.stack)
  }
  process.exit(1)
})
