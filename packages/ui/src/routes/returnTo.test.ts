import { describe, it, expect } from 'vitest'
import { safeReturnTo, buildLoginRedirect } from './returnTo'

describe('safeReturnTo', () => {
  it('accepts an in-app path with query and hash', () => {
    expect(safeReturnTo('/workspace/ws1?viewpoint=abc&x=1#top')).toBe(
      '/workspace/ws1?viewpoint=abc&x=1#top'
    )
  })
  it.each([
    '//evil.example/x',
    '/\\evil.example',
    'https://evil.example/x',
    'javascript:alert(1)',
    '/\t/evil.example',
    'workspace/1',
    '/login',
    '/login?x=1',
    '/login#a',
    '',
    null,
    undefined,
  ])('rejects %s', (value) => {
    expect(safeReturnTo(value)).toBeNull()
  })
})

describe('buildLoginRedirect', () => {
  it('keeps path, query and hash in the redirect parameter', () => {
    const url = buildLoginRedirect({
      pathname: '/workspace/w',
      search: '?viewpoint=a+b',
      hash: '#h',
    })
    expect(url.startsWith('/login?redirect=')).toBe(true)
    const back = new URLSearchParams(url.split('?').slice(1).join('?')).get('redirect')
    expect(back).toBe('/workspace/w?viewpoint=a+b#h')
  })
  it('does not ask to return to the root', () => {
    expect(buildLoginRedirect({ pathname: '/', search: '', hash: '' })).toBe('/login')
  })
})
