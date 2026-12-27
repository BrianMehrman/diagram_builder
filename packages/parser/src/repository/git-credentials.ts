import type { SimpleGitOptions } from 'simple-git'

/** What git needs from our environment: how to run, and how to reach the network */
const PASSED_ON = [
  'PATH',
  'HOME',
  'LANG',
  'LC_ALL',
  'TMPDIR',
  'SYSTEMROOT',
  'HTTPS_PROXY',
  'https_proxy',
  'NO_PROXY',
  'no_proxy',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
]

/** The user name that goes with a token. GitHub and GitLab accept any with a personal token. */
function userNameFor(host: string): string {
  if (host === 'github.com') return 'x-access-token'
  if (host === 'bitbucket.org') return 'x-token-auth'
  return 'oauth2'
}

/**
 * Gives git an access token through its environment. A token in the URL or in `-c` would be in
 * the process arguments, which every user of the machine can read with `ps`.
 *
 * The header is limited to the origin of the URL, so git never sends it to another host.
 */
export function gitCredentials(
  url: string,
  token: string
): { env: Record<string, string>; options: Partial<SimpleGitOptions> } {
  const { origin, hostname } = new globalThis.URL(url)
  const key = `http.${origin}/.extraHeader`
  const basic = Buffer.from(`${userNameFor(hostname)}:${token}`).toString('base64')

  const env: Record<string, string> = {
    GIT_TERMINAL_PROMPT: '0', // a refused token must fail, not wait for a password
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: key,
    GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
  }
  for (const name of PASSED_ON) {
    const value = process.env[name]
    if (value !== undefined) env[name] = value
  }

  return {
    env,
    options: {
      allowEnvironment: [
        'GIT_TERMINAL_PROMPT',
        'GIT_CONFIG_COUNT',
        'GIT_CONFIG_KEY_0',
        'GIT_CONFIG_VALUE_0',
      ],
      allowConfig: [key],
    },
  }
}
