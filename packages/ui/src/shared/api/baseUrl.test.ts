import { describe, it, expect } from 'vitest'
import { resolveApiBaseUrl } from './baseUrl'

describe('resolveApiBaseUrl', () => {
  it('uses VITE_API_URL when it is set', () => {
    expect(resolveApiBaseUrl({ VITE_API_URL: 'http://api.example:9000', DEV: true })).toBe(
      'http://api.example:9000'
    )
    expect(resolveApiBaseUrl({ VITE_API_URL: 'http://api.example:9000', DEV: false })).toBe(
      'http://api.example:9000'
    )
  })

  it('drops a trailing slash so endpoints that start with / join cleanly', () => {
    expect(resolveApiBaseUrl({ VITE_API_URL: 'http://api.example:9000/', DEV: false })).toBe(
      'http://api.example:9000'
    )
  })

  it('falls back to the default local API in development', () => {
    expect(resolveApiBaseUrl({ DEV: true })).toBe('http://localhost:8741')
  })

  it('uses the page origin (empty base) in a production build with no VITE_API_URL', () => {
    expect(resolveApiBaseUrl({ DEV: false })).toBe('')
  })

  it('treats an empty VITE_API_URL like an unset one', () => {
    expect(resolveApiBaseUrl({ VITE_API_URL: '', DEV: true })).toBe('http://localhost:8741')
    expect(resolveApiBaseUrl({ VITE_API_URL: '', DEV: false })).toBe('')
  })
})
