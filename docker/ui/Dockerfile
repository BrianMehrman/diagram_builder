# syntax=docker/dockerfile:1

# =============================================================================
# Stage 1: deps
# Install all dependencies including devDeps (needed for Vite + TypeScript).
# =============================================================================
FROM node:22.24.0-alpine3.25 AS deps

WORKDIR /app

# Copy workspace manifests before source to maximise layer cache reuse.
COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/
COPY packages/ui/package.json   ./packages/ui/

RUN npm ci

# =============================================================================
# Stage 2: builder
# Compile core (TypeScript) then build the UI (tsc + Vite).
# core must be built first — the UI imports @diagram-builder/core and resolves
# it via the workspace symlink to packages/core/dist/index.js.
# =============================================================================
FROM deps AS builder

# Root tsconfig is extended by each package
COPY tsconfig.json ./

COPY packages/core/ ./packages/core/
COPY packages/ui/   ./packages/ui/

RUN npm run build -w @diagram-builder/core && \
    npm run build -w @diagram-builder/ui

# =============================================================================
# Stage 3: runtime
# Serve the static Vite output via nginx. API and WebSocket traffic is proxied
# to the API service using the nginx config.
# =============================================================================
FROM nginx:1.27-alpine3.21 AS runtime

# The nginx image fills in templates at start: /etc/nginx/templates/*.template becomes
# /etc/nginx/conf.d/*.conf with environment variables substituted. Only variables starting with
# API_ are substituted, so nginx's own $host, $scheme and so on stay as they are.
ENV API_UPSTREAM=api:8741 \
    NGINX_ENVSUBST_FILTER=^API_

COPY --from=builder /app/packages/ui/dist /usr/share/nginx/html
COPY docker/ui/nginx.conf /etc/nginx/templates/default.conf.template

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
