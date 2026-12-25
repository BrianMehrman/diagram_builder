import { once } from 'node:events'
import { createServer, type RequestListener, type Server } from 'node:http'

/**
 * Start an app for supertest. Pass the returned server to request(), not the app.
 *
 * Given an app, supertest listens on all addresses but sends requests to 127.0.0.1.
 * macOS lets another program hold the same port on 127.0.0.1, and that program then
 * answers the test. Listening on 127.0.0.1 makes the system pick a port nobody holds.
 */
export async function startTestServer(app: RequestListener): Promise<Server> {
  const server = createServer(app)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return server
}
