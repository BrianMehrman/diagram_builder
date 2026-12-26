/**
 * Credential redaction
 *
 * Git error messages echo the URL that was used, and the URL carries the access token.
 * Everything that is logged, stored or returned must pass through here first.
 */

const REDACTED = '***'

/** `scheme://user:pass@host` and `scheme://token@host`, in any text */
const URL_CREDENTIALS = /([a-z][a-z0-9+.-]*:\/\/)[^\s/@'"]+@/gi

/** Well-known token shapes, in case a token turns up outside a URL */
const TOKEN_SHAPES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bglpat-[A-Za-z0-9_-]{16,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
]

/**
 * Removes credentials from text.
 *
 * @param text - Message, log line or error text
 * @param secrets - Exact secret values known to the caller (the token that was used)
 */
export function redactSecrets(
  text: string,
  secrets: ReadonlyArray<string | undefined> = []
): string {
  let result = text

  for (const secret of secrets) {
    if (!secret || secret.length < 3) continue
    for (const variant of new Set([secret, encodeURIComponent(secret), encodeURI(secret)])) {
      result = result.split(variant).join(REDACTED)
    }
  }

  result = result.replace(URL_CREDENTIALS, `$1${REDACTED}@`)
  for (const shape of TOKEN_SHAPES) {
    result = result.replace(shape, REDACTED)
  }
  return result
}

/** Redacts the message of an error and returns a plain string */
export function redactError(
  error: unknown,
  secrets: ReadonlyArray<string | undefined> = []
): string {
  return redactSecrets(error instanceof Error ? error.message : String(error), secrets)
}
