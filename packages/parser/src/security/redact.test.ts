import { describe, it, expect } from 'vitest'
import { redactSecrets, redactError } from './redact'

describe('redactSecrets', () => {
  it('removes a token from a URL', () => {
    const out = redactSecrets(
      "fatal: unable to access 'https://s3cr3t-token@github.com/a/b.git/'",
      ['s3cr3t-token']
    )
    expect(out).not.toContain('s3cr3t-token')
    expect(out).toContain('https://***@github.com/a/b.git/')
  })

  it('removes user:password pairs it was not told about', () => {
    expect(redactSecrets('clone https://user:hunter2@example.com/x.git failed')).not.toContain(
      'hunter2'
    )
  })

  it('removes the token outside a URL, and its URL-encoded form', () => {
    const token = 'a b/c+d'
    const out = redactSecrets(`bad ${token} and ${encodeURIComponent(token)}`, [token])
    expect(out).not.toContain('a b/c+d')
    expect(out).not.toContain(encodeURIComponent(token))
  })

  it('removes well-known token shapes', () => {
    const out = redactSecrets('token ghp_abcdefghijklmnopqrstuvwxyz0123456789 leaked')
    expect(out).not.toContain('ghp_')
  })

  it('leaves clean text alone and ignores empty secrets', () => {
    expect(redactSecrets('nothing to see', ['', undefined])).toBe('nothing to see')
  })

  it('redacts Error messages', () => {
    expect(redactError(new Error('x https://tok@h.com/'), ['tok'])).toBe('x https://***@h.com/')
  })
})
