import { Request, Response, NextFunction } from 'express'
import { HttpError } from '../errors'
import { afterBody } from './after-body'
import { createModuleLogger } from '../logger'
import { redactSecrets } from '@diagram-builder/parser'

const log = createModuleLogger('error-handler')

/**
 * RFC 7807 Problem Details interface
 * @see https://datatracker.ietf.org/doc/html/rfc7807
 */
export interface ProblemDetails {
  type: string
  title: string
  status: number
  detail: string
  instance: string
  stack?: string
}

/**
 * Status of an error. Express reports an unreadable or too large body with an error of its own
 * that has a 4xx status and is marked safe to show.
 */
function statusOf(err: Error): number {
  if (err instanceof HttpError) return err.status
  const { status, expose } = err as Error & { status?: unknown; expose?: unknown }
  const isClientError = typeof status === 'number' && status >= 400 && status < 500
  return expose === true && isClientError ? status : 500
}

/**
 * Global error handling middleware
 * Catches all errors and formats them as RFC 7807 Problem Details
 */
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  // Determine status code
  const status = statusOf(err)

  // Determine error type URL
  const type =
    err instanceof HttpError && err.type
      ? err.type
      : `https://diagram-builder.io/errors/${err.name}`

  // Determine detail message
  const detail = redactSecrets(err instanceof HttpError && err.detail ? err.detail : err.message)

  // Build RFC 7807 Problem Details response
  const problemDetails: ProblemDetails = {
    type,
    title: redactSecrets(err.message),
    status,
    detail,
    instance: req.path,
  }

  // Include stack trace ONLY in development mode
  if (process.env.NODE_ENV === 'development' && err.stack) {
    problemDetails.stack = redactSecrets(err.stack)
  }

  // Log error for monitoring
  log.error('unhandled error', {
    status,
    type,
    message: redactSecrets(err.message),
    path: req.path,
    ...(process.env.NODE_ENV === 'development' && err.stack && { stack: redactSecrets(err.stack) }),
  })

  // Send RFC 7807 response. The body may be unread: a refused sign-in comes before the parser
  afterBody(req, res, () => void res.status(status).json(problemDetails))
}
