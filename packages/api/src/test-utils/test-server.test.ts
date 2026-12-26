import { afterEach, describe, expect, it } from 'vitest'
import express from 'express'
import request from 'supertest'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { startTestServer } from './test-server'

describe('startTestServer', () => {
  let server: Server | undefined
  afterEach(() => server?.close())

  it('serves the app on 127.0.0.1, so no other program can share its port', async () => {
    const api = express()
    api.get('/ping', (_req, res) => {
      res.json({ ok: true })
    })

    server = await startTestServer(api)

    expect((server.address() as AddressInfo).address).toBe('127.0.0.1')
    expect((await request(server).get('/ping')).body).toEqual({ ok: true })
  })
})
