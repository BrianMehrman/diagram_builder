import { Request, Response, NextFunction } from 'express'
import { HttpError } from '../errors'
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
 * Global error handling middleware
 * Catches all errors and formats them as RFC 7807 Problem Details
 */
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  // Determine status code
  const status = err instanceof HttpError ? err.status : 500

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

  // Send RFC 7807 response
  res.status(status).json(problemDetails)
}
