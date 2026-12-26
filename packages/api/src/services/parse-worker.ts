/**
 * Parse worker: runs in a child process, never in the API process.
 *
 * Parsing is CPU-bound and synchronous (tree-sitter), so it blocks whatever thread runs it.
 * In a child process the API keeps answering requests, and the parent can end the parse for real
 * by killing the process when PARSE_TIMEOUT_MS passes. A child process is used instead of a
 * worker thread because tree-sitter is a native module, which does not reliably load in threads.
 *
 * Protocol: the parent sends one `{ repoConfig, name }` message; the worker replies with
 * `{ type: 'result', ivm }` or `{ type: 'error', message }` and exits.
 */

import { runParserPipeline, redactError, type RepositoryConfig } from '@diagram-builder/parser'
import type { ParseWorkerRequest, ParseWorkerReply } from './parse-runner'

function reply(message: ParseWorkerReply, exitCode: number): void {
  if (!process.send) {
    process.exit(exitCode)
  }
  process.send(message, undefined, undefined, (error: Error | null) => {
    process.exit(error ? 1 : exitCode)
  })
}

process.once('message', (request: ParseWorkerRequest) => {
  const config: RepositoryConfig = request.repoConfig
  const secrets = [config.auth?.token]
  runParserPipeline(config, { name: request.name }).then(
    (ivm) => reply({ type: 'result', ivm }, 0),
    (error: unknown) => reply({ type: 'error', message: redactError(error, secrets) }, 1)
  )
})

process.on('uncaughtException', (error) => {
  reply({ type: 'error', message: redactError(error) }, 1)
})
