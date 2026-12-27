export interface ParserObservabilityConfig {
  OTEL_ENABLED: boolean
  OTEL_SERVICE_NAME: string
  OTEL_EXPORTER_OTLP_ENDPOINT: string
  OTEL_METRICS_PORT: number
  LOKI_ENABLED: boolean
  LOKI_HOST: string
}

export function getParserConfig(): ParserObservabilityConfig {
  return {
    OTEL_ENABLED: process.env.OTEL_ENABLED === 'true',
    OTEL_SERVICE_NAME: process.env.OTEL_SERVICE_NAME ?? 'diagram-builder-parser',
    OTEL_EXPORTER_OTLP_ENDPOINT: process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318',
    OTEL_METRICS_PORT: Number(process.env.PARSER_METRICS_PORT) || 9465,
    LOKI_ENABLED: process.env.LOKI_ENABLED === 'true',
    LOKI_HOST: process.env.LOKI_HOST ?? 'http://localhost:3100',
  }
}

/**
 * Address the metrics endpoint listens on. It follows HOST, like the API itself: a container sets
 * 0.0.0.0 so Prometheus can reach it, a developer's machine stays private. `localhost` becomes
 * 127.0.0.1, because it may resolve to ::1 only. (The exporter's own default is `localhost`.)
 */
export function metricsHost(env: NodeJS.ProcessEnv = process.env): string {
  if (env.HOST) return env.HOST === 'localhost' ? '127.0.0.1' : env.HOST
  return env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'
}
