/**
 * Return-to address for the sign-in redirect.
 * Only paths inside the app are allowed: the value comes from the address bar.
 */

export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/')) return null
  // `//host` and `/\host` are read by browsers as another origin
  if (value.startsWith('//') || value.startsWith('/\\')) return null
  if ([...value].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return null
  const path = value.split(/[?#]/)[0] ?? ''
  if (path === '/login' || path.startsWith('/login/')) return null
  return value
}

export function buildLoginRedirect(location: {
  pathname: string
  search: string
  hash: string
}): string {
  const target = `${location.pathname}${location.search}${location.hash}`
  const safe = target === '/' ? null : safeReturnTo(target)
  return safe ? `/login?redirect=${encodeURIComponent(safe)}` : '/login'
}
