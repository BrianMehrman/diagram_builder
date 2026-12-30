/**
 * A request may be refused before its body is read (401, 429). The caller must get the answer,
 * also when it is still sending: with `Connection: close`, as nginx sends it, Node closes the
 * socket after the answer, and a caller in the middle of its body sees ECONNRESET instead.
 */

import http, { type Server } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import express from 'express'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startTestServer } from '../test-utils/test-server'
import { MAX_DRAINED_BYTES } from './after-body'
import { authenticate } from './auth'
import { errorHandler } from './error-handler'
import { createApiRateLimiter } from './rate-limit'

const BODY = 'x'.repeat(1_100_000)

describe('an answer to a request whose body was not read', () => {
  let server: Server
  let port: number
  /** Status and `Connection` header of each answer, as the server sent it */
  const answers: Array<[number, unknown]> = []

  beforeAll(async () => {
    const app = express()
    const noneLeft = { enabled: true, windowMs: 600_000, maxRequests: 0, maxLoginAttempts: 0 }
    app.use((_req, res, next) => {
      res.on('finish', () => answers.push([res.statusCode, res.getHeader('connection')]))
      next()
    })
    app.put('/limited', createApiRateLimiter(noneLeft))
    app.put('/private', authenticate)
    app.use(errorHandler)
    server = await startTestServer(app)
    port = (server.address() as AddressInfo).port
  })
  afterAll(() => {
    server.closeAllConnections()
    server.close()
  })

  const put = (path: string) =>
    new Promise<number | string | undefined>((resolve) => {
      const req = http.request(
        {
          port,
          host: '127.0.0.1',
          method: 'PUT',
          path,
          agent: false,
          headers: { Connection: 'close', 'Content-Length': BODY.length },
        },
        (res) => {
          res.resume()
          res.on('end', () => resolve(res.statusCode))
        }
      )
      req.on('error', (error) => resolve(error.message))
      req.end(BODY)
    })

  // Without the wait about half of them fail, so 30 in a row cannot pass by luck
  it.each([
    ['/private', 401],
    ['/limited', 429],
  ])('%s always answers %i to a caller that closes', async (path, status) => {
    const received = []
    for (let i = 0; i < 30; i++) received.push(await put(path))
    expect(received).toEqual(Array(30).fill(status))
  })

  it('answers a body that never ends, and closes the connection', async () => {
    const socket = connect(port, '127.0.0.1')
    // The server hangs up while this is still sending, so the answer itself may be lost here
    socket.resume()
    socket.on('error', () => {})
    socket.write('PUT /private HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n')
    const chunk = `10000\r\n${'x'.repeat(0x10000)}\r\n`
    let sent = 0
    const sending = setInterval(() => {
      if (socket.destroyed || sent > 4 * MAX_DRAINED_BYTES) return
      sent += chunk.length
      socket.write(chunk)
    }, 1)
    // Not `once` of node:events: it fails on the reset that is expected here
    await new Promise((resolve) => socket.once('close', resolve))
    clearInterval(sending)
    expect(answers.at(-1)).toEqual([401, 'close'])
    expect(sent).toBeLessThan(4 * MAX_DRAINED_BYTES)
  })
})
