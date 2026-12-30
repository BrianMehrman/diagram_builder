import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDriver } from './neo4j-config'
import { connectDatabase } from './neo4j-client'
import { runQuery } from './query-utils'

vi.mock('./neo4j-config', () => ({ getDriver: vi.fn(), closeDriver: vi.fn() }))

const run = vi.fn()
const close = vi.fn(async () => undefined)

describe('connectDatabase', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getDriver).mockReturnValue({
      session: () => ({ run, close }),
    } as unknown as ReturnType<typeof getDriver>)
  })

  it('asks the database something, and closes the session', async () => {
    run.mockResolvedValue({ records: [] })
    await connectDatabase()
    expect(run).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })

  it('says why it cannot connect, and still closes the session', async () => {
    run.mockRejectedValue(new Error('refused'))
    await expect(connectDatabase()).rejects.toThrow('Neo4j connection failed: refused')
    expect(close).toHaveBeenCalledOnce()
  })
})

it('a failed query reaches the caller, and closes its session', async () => {
  close.mockClear()
  run.mockRejectedValue(new Error('syntax'))
  await expect(runQuery('MATCH')).rejects.toThrow('syntax')
  expect(close).toHaveBeenCalledOnce()
})
