import { describe, it, expect, afterEach } from 'vitest'
import { getParserConfig, metricsHost } from './config'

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

describe('metricsHost', () => {
  it('follows HOST, so a container can be scraped', () => {
    expect(metricsHost({ HOST: '0.0.0.0' })).toBe('0.0.0.0')
  })
  it('uses IPv4 loopback for localhost and when HOST is unset in development', () => {
    expect(metricsHost({ HOST: 'localhost' })).toBe('127.0.0.1')
    expect(metricsHost({ NODE_ENV: 'development' })).toBe('127.0.0.1')
  })
  it('listens on all interfaces in production when HOST is unset, like the API', () => {
    expect(metricsHost({ NODE_ENV: 'production' })).toBe('0.0.0.0')
  })
})
