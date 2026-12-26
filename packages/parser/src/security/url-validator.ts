/**
 * URL Validation
 *
 * Validates and sanitizes repository URLs to prevent SSRF attacks
 * Ensures only safe, public repositories can be accessed
 */

import { URL } from 'url'
import path from 'path'
import { logger } from '../logger.js'

export interface UrlValidationResult {
  isValid: boolean
  error?: string
  sanitizedUrl?: string
}

/**
 * Blocked domains and IP ranges (prevent SSRF)
 */
const BLOCKED_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '169.254.169.254', // AWS metadata endpoint
  'metadata.google.internal', // GCP metadata endpoint
]

/**
 * Git hosts that may be imported from unless the deployment says otherwise
 */
export const DEFAULT_ALLOWED_GIT_HOSTS: readonly string[] = [
  'github.com',
  'gitlab.com',
  'bitbucket.org',
]

export interface UrlValidationOptions {
  /**
   * Hosts that may be cloned from. Each entry is an exact host name, with a port when it is not
   * 443 (`git.example.com` or `git.example.com:8443`). Defaults to {@link DEFAULT_ALLOWED_GIT_HOSTS}.
   */
  allowedHosts?: readonly string[]
}

/**
 * Parses a comma-separated host list (the ALLOWED_GIT_HOSTS setting).
 * An empty or missing value gives the default list.
 */
export function parseAllowedGitHosts(value: string | undefined): string[] {
  const hosts = (value ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase().replace(/\.$/, ''))
    .filter((host) => host.length > 0)
  return hosts.length > 0 ? hosts : [...DEFAULT_ALLOWED_GIT_HOSTS]
}

/**
 * Check if IP is in private range
 */
function isPrivateIp(hostname: string): boolean {
  // IPv4 private ranges
  const privateRanges = [
    /^10\./, // 10.0.0.0/8
    /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12
    /^192\.168\./, // 192.168.0.0/16
    /^127\./, // loopback
    /^169\.254\./, // link-local
    /^\[(::1|fc|fd|fe80)/i, // IPv6 loopback, unique-local, link-local
  ]

  return privateRanges.some((range) => range.test(hostname))
}

/**
 * Validate repository URL
 *
 * Only HTTPS URLs on an allowed host are accepted. SSH, other schemes, embedded credentials,
 * ports other than 443 (unless listed with the host) and hosts that only match by suffix
 * (`evilgithub.com`, `github.com.evil.io`) are rejected. Returns the sanitized URL when valid.
 */
export function validateRepositoryUrl(
  urlString: string,
  options: UrlValidationOptions = {}
): UrlValidationResult {
  const allowedHosts = (options.allowedHosts ?? DEFAULT_ALLOWED_GIT_HOSTS).map((host) =>
    host.toLowerCase()
  )

  // URL parsing is forgiving: it trims spaces, turns backslashes into slashes and drops tabs and
  // newlines. Those forms let a URL read differently to this check and to git, so refuse them.
  // eslint-disable-next-line no-control-regex
  if (/[\s\\\u0000-\u001f\u007f]/.test(urlString)) {
    return {
      isValid: false,
      error: 'Invalid URL format: whitespace, control characters and backslashes are not allowed',
    }
  }

  try {
    const url = new URL(urlString)

    if (url.protocol !== 'https:') {
      return {
        isValid: false,
        error: `Invalid protocol: ${url.protocol}. Only https is allowed (SSH and git:// URLs are not supported).`,
      }
    }

    if (url.username !== '' || url.password !== '') {
      return {
        isValid: false,
        error: 'URLs with embedded credentials are not allowed. Pass an access token separately.',
      }
    }

    const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
    if (BLOCKED_HOSTS.includes(hostname)) {
      logger.warn(`Blocked repository URL with forbidden host: ${hostname}`)
      return {
        isValid: false,
        error: `Blocked host: ${hostname}. Cannot access localhost or internal services.`,
      }
    }

    if (isPrivateIp(hostname)) {
      logger.warn(`Blocked repository URL with private IP: ${hostname}`)
      return {
        isValid: false,
        error: `Blocked private IP address: ${hostname}`,
      }
    }

    // Exact match on host (and port, when it is not the default). Never match by suffix.
    const host = url.host.toLowerCase().replace(/\.(?=$|:)/, '')
    if (!allowedHosts.includes(host)) {
      logger.warn(`Repository URL from non-whitelisted host: ${host}`)
      return {
        isValid: false,
        error: `Host not allowed: ${host}. Only ${allowedHosts.join(', ')} are supported.`,
      }
    }

    return {
      isValid: true,
      sanitizedUrl: url.toString(),
    }
  } catch (error) {
    logger.error('Invalid repository URL format:', error)
    return {
      isValid: false,
      error: `Invalid URL format: ${error instanceof Error ? error.message : 'Unknown error'}`,
    }
  }
}

/**
 * Check a branch name before it is passed to git.
 * A name that starts with `-` would be read by git as an option.
 *
 * @returns An error message, or null when the name is safe
 */
export function validateBranchName(branch: string): string | null {
  if (branch.length === 0 || branch.length > 255) {
    return 'Branch name must be between 1 and 255 characters'
  }
  if (branch.startsWith('-')) {
    return 'Branch name must not start with "-"'
  }
  if (
    // eslint-disable-next-line no-control-regex
    /[\s\u0000-\u001f\u007f~^:?*[\\]/.test(branch) ||
    branch.includes('..') ||
    branch.includes('@{')
  ) {
    return 'Branch name contains characters that git does not allow'
  }
  return null
}

/**
 * Sanitize file path to prevent directory traversal
 * Removes .. and ensures path stays within allowed directory
 */
export function sanitizeFilePath(filePath: string, baseDir: string): string | null {
  try {
    // Normalize path and resolve to absolute
    const normalizedPath = path.normalize(filePath)
    const absolutePath = path.resolve(baseDir, normalizedPath)

    // Ensure resolved path is within base directory
    if (!absolutePath.startsWith(path.resolve(baseDir))) {
      logger.warn(`Path traversal attempt detected: ${filePath}`)
      return null
    }

    return absolutePath
  } catch (error) {
    logger.error('Error sanitizing file path:', error)
    return null
  }
}
