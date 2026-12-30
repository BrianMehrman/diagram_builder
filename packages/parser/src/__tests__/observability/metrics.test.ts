import { describe, it, expect } from 'vitest'

describe('parser metrics instruments', () => {
  it('instruments are safe to call without initialization', async () => {
    const { parserFilesTotal, parserRunDuration, parserErrorsTotal } =
      await import('../../observability/metrics')
    expect(() =>
      parserFilesTotal.add(1, { language: 'typescript', status: 'parsed' })
    ).not.toThrow()
    expect(() =>
      parserRunDuration.record(0.5, { language: 'typescript', phase: 'scan' })
    ).not.toThrow()
    expect(() =>
      parserErrorsTotal.add(1, { language: 'typescript', error_type: 'parse_error' })
    ).not.toThrow()
  })
})
