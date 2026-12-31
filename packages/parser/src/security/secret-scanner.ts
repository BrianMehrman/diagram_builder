/**
 * Secret Scanner
 *
 * Scans file contents for common secret patterns (API keys, tokens, passwords)
 * Supports warn, redact, or fail actions based on configuration
 *
 * The parser pipeline runs every file it reads through scanAndProcessFile before anything is
 * parsed. A secret's value may only be in SecretMatch.match: never log it or put it in an error.
 */

import { getParserConfig } from '../config.js'
import { logger } from '../logger.js'

export interface SecretMatch {
  pattern: string
  /** The secret itself */
  match: string
  /** Line and column where `match` starts, counted from 1 */
  line: number
  column: number
}

export interface SecretScanResult {
  filePath: string
  /** In file order, without overlaps */
  secrets: SecretMatch[]
  action: 'warn' | 'redact' | 'fail'
}

/** What was found in one import so far */
export interface SecretTally {
  files: number
  secrets: number
}

const REDACTED = '[REDACTED]'
const PRIVATE_KEY = 'Private Key'

/** After this many files with secrets, an import logs only its summary */
const MAX_LOGGED_FILES = 20
/** Most line numbers or secrets named in one log line or error */
const MAX_LISTED = 5

interface SecretPattern {
  name: string
  /** The secret is the group `value`, which must end the match, or else the whole match */
  pattern: RegExp
  accept?: (value: string) => boolean
}

/** The rest of a quoted string: no line break, no `${...}`, which means the value is elsewhere */
const quoted = (minLength: number): string =>
  `(?<quote>['"\`])(?<value>(?:\\\\.|(?!\\k<quote>|\\$\\{)[^\\\\\\r\\n]){${minLength},1000})(?=\\k<quote>)`
const assigned = `['"]?\\s{0,20}[:=]\\s{0,20}`

/**
 * Secret patterns to detect, the most specific first: a secret that several match is reported
 * under the first name. Every repetition has a limit: without one, a long line can make the scan
 * slow or overflow the stack of the regular expression engine.
 */
const SECRET_PATTERNS: SecretPattern[] = [
  // AWS
  {
    name: 'AWS Access Key ID',
    pattern: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/g,
  },

  // GitHub
  { name: 'GitHub Personal Access Token', pattern: /ghp_[a-zA-Z0-9]{36,1000}/g },
  { name: 'GitHub Fine-grained PAT', pattern: /github_pat_[a-zA-Z0-9]{22}_[a-zA-Z0-9]{59,1000}/g },
  { name: 'GitHub OAuth Token', pattern: /gho_[a-zA-Z0-9]{36,1000}/g },

  // GitLab
  { name: 'GitLab Personal Access Token', pattern: /glpat-[a-zA-Z0-9_-]{20,1000}/g },

  // Slack
  { name: 'Slack Token', pattern: /xox[baprs]-(?:[0-9]{10,13}-){2,3}[a-zA-Z0-9]{24,1000}/g },

  // Stripe
  { name: 'Stripe API Key', pattern: /sk_live_[a-zA-Z0-9]{24,1000}/g },

  // Private keys: everything between the markers, or the first line when the end is missing.
  // The body may be a quoted string per line, so quotes, commas, `+` and `\n` are part of it.
  {
    name: PRIVATE_KEY,
    pattern:
      /-----BEGIN (?:[A-Z]+ ){0,3}PRIVATE KEY-----(?<value>(?:[A-Za-z0-9+/=\s\\'"`,:]|-(?!-)){1,20000}(?=-----END)|(?:\\[nr]|[\s'"`+,]){0,64}[A-Za-z0-9+/=]{16,20000})/g,
    accept: (value) => /[A-Za-z0-9+/=]{16}/.test(value),
  },

  // Generic patterns
  {
    name: 'Password in Config',
    pattern: new RegExp(`(?:password|passwd|pwd)${assigned}${quoted(8)}`, 'gi'),
  },
  {
    name: 'API Key',
    pattern: new RegExp(`(?:api[_-]?key|access[_-]?token)${assigned}${quoted(16)}`, 'gi'),
  },

  // Generic high-entropy strings that might be secrets. Longer ones are inlined data.
  {
    name: 'High-Entropy String',
    pattern: /(?<quote>['"`])(?<value>[a-zA-Z0-9/+]{32,256}={0,2})(?=\k<quote>)/g,
    accept: looksRandom,
  },
]

/**
 * Tells a random string from a path, an identifier or a hash: it mixes digits with both cases,
 * is no alphabet, and holds more than 4.3 bits per character (a hex hash has at most 4)
 */
function looksRandom(value: string): boolean {
  if (!/[0-9]/.test(value) || !/[a-z]/.test(value) || !/[A-Z]/.test(value)) return false
  if (/abcdefgh|01234567/i.test(value)) return false
  const counts = new Map<string, number>()
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1)
  let bits = 0
  for (const count of counts.values()) {
    bits -= (count / value.length) * Math.log2(count / value.length)
  }
  return bits > 4.3
}

interface Span {
  pattern: string
  start: number
  end: number
}

/** Finds every secret; matches that overlap become one, under the most specific name */
function findSpans(content: string): Span[] {
  const found: Array<Span & { rank: number }> = []
  SECRET_PATTERNS.forEach(({ name, pattern, accept }, rank) => {
    for (const match of content.matchAll(pattern)) {
      const value = match.groups?.['value'] ?? match[0]
      if (accept && !accept(value)) continue
      const end = match.index + match[0].length
      found.push({ pattern: name, start: end - value.length, end, rank })
    }
  })
  found.sort((a, b) => a.start - b.start)

  const merged: typeof found = []
  for (const span of found) {
    const last = merged.at(-1)
    if (!last || span.start >= last.end) {
      merged.push(span)
      continue
    }
    last.end = Math.max(last.end, span.end)
    if (span.rank < last.rank) {
      last.rank = span.rank
      last.pattern = span.pattern
    }
  }
  return merged
}

/**
 * Scan file content for secrets
 */
export function scanFileContent(filePath: string, content: string): SecretScanResult | null {
  const config = getParserConfig()

  if (!config.ENABLE_SECRET_SCANNING) {
    return null
  }

  const spans = findSpans(content)
  if (spans.length === 0) {
    return null
  }

  let line = 1
  let lineStart = 0
  let lineEnd = content.indexOf('\n')
  const secrets = spans.map(({ pattern, start, end }): SecretMatch => {
    while (lineEnd !== -1 && lineEnd < start) {
      line++
      lineStart = lineEnd + 1
      lineEnd = content.indexOf('\n', lineStart)
    }
    return { pattern, match: content.slice(start, end), line, column: start - lineStart + 1 }
  })

  return { filePath, secrets, action: config.SECRET_ACTION }
}

/** Replaces the secrets of a scan. Only the values go, so lines and syntax stay as they were. */
function redactContent(content: string, secrets: SecretMatch[]): string {
  const parts: string[] = []
  let done = 0
  let line = 1
  let lineStart = 0
  for (const secret of secrets) {
    for (; line < secret.line; line++) lineStart = content.indexOf('\n', lineStart) + 1
    const start = lineStart + secret.column - 1
    parts.push(content.slice(done, start), replacementFor(secret))
    done = start + secret.match.length
  }
  parts.push(content.slice(done))
  return parts.join('')
}

function replacementFor({ pattern, match }: SecretMatch): string {
  if (pattern !== PRIVATE_KEY) return REDACTED
  // Over several lines, perhaps one string each: keep the line breaks, `\n` and quotes
  return match.replace(/\\[nrt]|[A-Za-z0-9+/=]{4,}/g, (part) =>
    part.startsWith('\\') ? part : REDACTED
  )
}

/**
 * Process secret scan result based on action
 * Returns: modified content (if redacting) or original content
 * Throws: if action is 'fail'
 *
 * @param log - Whether to log a line about this file
 */
export function processSecretScanResult(
  content: string,
  result: SecretScanResult,
  log = true
): string {
  const { filePath, secrets, action } = result

  if (action === 'fail') {
    // Throw error to abort parsing
    const listed = secrets.slice(0, MAX_LISTED).map((s) => `${s.pattern} at line ${s.line}`)
    if (secrets.length > MAX_LISTED) listed.push(`${secrets.length - MAX_LISTED} more`)
    throw new Error(
      `Security violation: Secrets detected in ${filePath} (${listed.join(', ')}). ` +
        'Nothing was imported, because SECRET_ACTION is "fail"'
    )
  }

  if (log) {
    logger.warn(action === 'redact' ? 'Secrets redacted in file' : 'Secrets detected in file', {
      filePath,
      secretCount: secrets.length,
      patterns: [...new Set(secrets.map((s) => s.pattern))],
      firstLines: [...new Set(secrets.map((s) => s.line))].slice(0, MAX_LISTED),
    })
  }

  return action === 'redact' ? redactContent(content, secrets) : content
}

/**
 * Scan and process file content in one step
 * Returns: potentially modified content (if redacting)
 * Throws: if action is 'fail' and secrets found
 *
 * @param tally - Counts what an import finds and limits how many files it logs
 */
export function scanAndProcessFile(filePath: string, content: string, tally?: SecretTally): string {
  const result = scanFileContent(filePath, content)

  if (!result) {
    return content
  }

  if (tally) {
    tally.files++
    tally.secrets += result.secrets.length
  }
  return processSecretScanResult(content, result, !tally || tally.files <= MAX_LOGGED_FILES)
}

/** Logs one line about the whole import, if it held secrets */
export function logSecretSummary(tally: SecretTally): void {
  if (tally.files === 0) return
  logger.warn('Secrets found in this import', {
    filesWithSecrets: tally.files,
    secretCount: tally.secrets,
    action: getParserConfig().SECRET_ACTION,
    ...(tally.files > MAX_LOGGED_FILES && { filesNotListed: tally.files - MAX_LOGGED_FILES }),
  })
}
