import { describe, it, expect, afterEach } from 'vitest'
import { getParserConfig } from './config'

describe('getParserConfig (observability)', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  it('serves parser metrics on 9465 unless PARSER_METRICS_PORT is set', () => {
    delete process.env.PARSER_METRICS_PORT
    expect(getParserConfig().OTEL_METRICS_PORT).toBe(9465)
    process.env.PARSER_METRICS_PORT = '19465'
    expect(getParserConfig().OTEL_METRICS_PORT).toBe(19465)
  })

  it('ignores a PARSER_METRICS_PORT that is not a number', () => {
    process.env.PARSER_METRICS_PORT = 'abc'
    expect(getParserConfig().OTEL_METRICS_PORT).toBe(9465)
  })

  it('is off unless OTEL_ENABLED is exactly "true"', () => {
    process.env.OTEL_ENABLED = 'false'
    expect(getParserConfig().OTEL_ENABLED).toBe(false)
    process.env.OTEL_ENABLED = 'true'
    expect(getParserConfig().OTEL_ENABLED).toBe(true)
  })
})
