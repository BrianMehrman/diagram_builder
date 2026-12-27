/**
 * The access token must reach git without appearing in its arguments, which every user of the
 * machine can read with `ps`.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { simpleGit } from 'simple-git'
import { cloneRepository } from './git-cloner'
import { gitCredentials } from './git-credentials'

const TOKEN = 'tok-3f9a1c7e2b5d4a68'
const basic = (user: string): string => Buffer.from(`${user}:${TOKEN}`).toString('base64')

describe('cloning with a token', () => {
  let dir: string
  let originalPath: string | undefined

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'git-credentials-test-'))
    originalPath = process.env.PATH
    // A stand-in git that records how it was started
    await fs.writeFile(
      path.join(dir, 'git'),
      `#!/bin/sh\nprintf '%s\\n' "$@" >> '${dir}/args'\nenv >> '${dir}/env'\n`,
      { mode: 0o755 }
    )
    process.env.PATH = `${dir}:${originalPath}`
    process.env.JWT_SECRET = 'must-not-reach-git'
  })

  afterEach(async () => {
    process.env.PATH = originalPath
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('keeps the token out of the arguments and gives it to git in the environment', async () => {
    await cloneRepository('https://github.com/o/r.git', {
      auth: { token: TOKEN },
      targetDir: path.join(dir, 'clone'),
    })

    const args = await fs.readFile(path.join(dir, 'args'), 'utf8')
    expect(args).toContain('https://github.com/o/r.git')
    expect(args).not.toContain(TOKEN)
    expect(args).not.toContain(basic('x-access-token'))

    const env = await fs.readFile(path.join(dir, 'env'), 'utf8')
    expect(env).toContain(`Authorization: Basic ${basic('x-access-token')}`)
    expect(env).not.toContain('must-not-reach-git')
  })
})

describe('gitCredentials', () => {
  it('uses the user name each host expects with a token', () => {
    const header = (url: string): string | undefined =>
      gitCredentials(url, TOKEN).env.GIT_CONFIG_VALUE_0
    expect(header('https://github.com/o/r.git')).toContain(basic('x-access-token'))
    expect(header('https://bitbucket.org/o/r.git')).toContain(basic('x-token-auth'))
    expect(header('https://gitlab.com/o/r.git')).toContain(basic('oauth2'))
    expect(header('https://git.example.com/o/r.git')).toContain(basic('oauth2'))
  })

  it('sends the header to the host of the URL only', async () => {
    const seen: Record<string, Array<string | undefined>> = { own: [], other: [] }
    const listen = async (name: string): Promise<{ server: http.Server; origin: string }> => {
      const server = http.createServer((req, res) => {
        seen[name]?.push(req.headers.authorization)
        res.statusCode = 404
        res.end()
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
    }
    const own = await listen('own')
    const other = await listen('other')
    try {
      const { env, options } = gitCredentials(`${own.origin}/o/r.git`, TOKEN)
      for (const { origin } of [own, other]) {
        await simpleGit(options)
          .env(env)
          .listRemote([`${origin}/o/r.git`])
          .catch(() => undefined)
      }
      expect(seen.own?.[0]).toBe(`Basic ${basic('oauth2')}`)
      expect(seen.other?.length).toBeGreaterThan(0)
      expect(seen.other?.every((value) => value === undefined)).toBe(true)
    } finally {
      own.server.close()
      other.server.close()
    }
  })
})
