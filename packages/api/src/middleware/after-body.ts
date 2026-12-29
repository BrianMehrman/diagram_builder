/**
 * Answers a request once its body has arrived.
 *
 * A request can be refused before its body is read. With `Connection: close`, which nginx sends to
 * the API, Node closes the socket right after the answer. A caller that is still sending then gets
 * a connection reset, and often never sees the answer. So the rest of the body is received and
 * thrown away first; it is never kept or parsed.
 */

import type { Request, Response } from 'express'

/** More than any body the API accepts (1 MB) */
export const MAX_DRAINED_BYTES = 2_000_000
const MAX_WAIT_MS = 5_000

/** Calls `answer` when the body is in, or when it is too large or too slow to wait for */
export function afterBody(req: Request, res: Response, answer: () => void): void {
  // `complete` is false only while there is more to receive
  if (req.complete !== false || req.destroyed) {
    answer()
    return
  }

  let received = 0
  const finish = () => {
    clearTimeout(timer)
    req.off('data', onData).off('end', finish).off('close', finish)
    if (!res.headersSent) answer()
  }
  const giveUp = () => {
    // Otherwise Node keeps reading the rest to use the connection again
    if (!res.headersSent) res.set('Connection', 'close')
    finish()
  }
  const onData = (chunk: Buffer) => {
    received += chunk.length
    if (received > MAX_DRAINED_BYTES) giveUp()
  }
  const timer = setTimeout(giveUp, MAX_WAIT_MS)
  // Listening to `data` makes the request flow
  req.on('data', onData).on('end', finish).on('close', finish)
}
