# syntax=docker/dockerfile:1

# =============================================================================
# Stage 1: deps
# Install all dependencies including devDeps (needed for TypeScript compilation)
# and native build tools (needed for tree-sitter bindings).
# =============================================================================
FROM node:22.24.0-alpine3.25 AS deps

WORKDIR /app

# Build tools required to compile tree-sitter native bindings during npm ci
RUN apk add --no-cache python3 make g++

# Copy workspace manifests before source to maximise layer cache reuse.
# A source change won't invalidate the npm ci layer unless package files change.
COPY package.json package-lock.json ./
COPY packages/core/package.json    ./packages/core/
COPY packages/parser/package.json  ./packages/parser/
COPY packages/api/package.json     ./packages/api/

RUN npm ci

# =============================================================================
# Stage 2: builder
# Compile TypeScript for core → parser → api (dependency order).
# parser/tsconfig.json includes ../core/src/ivm so both source trees must be
# present before building the parser.
# =============================================================================
FROM deps AS builder

# Root tsconfig is extended by each package
COPY tsconfig.json ./

# Copy full source for the three packages the API depends on
COPY packages/core/   ./packages/core/
COPY packages/parser/ ./packages/parser/
COPY packages/api/    ./packages/api/

RUN npm run build -w @diagram-builder/core   && \
    npm run build -w @diagram-builder/parser  && \
    npm run build -w @diagram-builder/api

# Remove devDependencies to reduce the size of node_modules copied to runtime.
# Workspace symlinks (node_modules/@diagram-builder/*) are preserved because
# the internal packages are listed under "dependencies", not "devDependencies".
RUN npm prune --omit=dev

# npm sometimes cannot hoist a package to the root and installs it under packages/<name>/node_modules
# (OpenTelemetry does, because the UI needs an older @opentelemetry/api). Those folders hold
# runtime dependencies too, so the runtime stage copies them. Create them empty first so the COPY
# below works whether or not npm nested anything.
RUN mkdir -p packages/core/node_modules packages/parser/node_modules packages/api/node_modules

# =============================================================================
# Stage 3: runtime
# Minimal image containing only compiled output and production node_modules.
# =============================================================================
FROM node:22.24.0-alpine3.25 AS runtime

# git: imports from a Git URL clone into the container's temp folder (/tmp, writable by the
# non-root node user). Without it every Git import fails.
RUN apk add --no-cache git

WORKDIR /app

# Pruned node_modules — includes workspace symlinks pointing to /app/packages/*
COPY --from=builder --chown=node:node /app/node_modules     ./node_modules
COPY --from=builder --chown=node:node /app/package.json     ./

# core — symlink target: node_modules/@diagram-builder/core → packages/core
COPY --from=builder --chown=node:node /app/packages/core/dist        ./packages/core/dist
COPY --from=builder --chown=node:node /app/packages/core/package.json ./packages/core/
COPY --from=builder --chown=node:node /app/packages/core/node_modules ./packages/core/node_modules

# parser — symlink target: node_modules/@diagram-builder/parser → packages/parser
# dist path is packages/parser/dist/parser/src/... (no rootDir in tsconfig)
COPY --from=builder --chown=node:node /app/packages/parser/dist        ./packages/parser/dist
COPY --from=builder --chown=node:node /app/packages/parser/package.json ./packages/parser/
COPY --from=builder --chown=node:node /app/packages/parser/node_modules ./packages/parser/node_modules

# api
COPY --from=builder --chown=node:node /app/packages/api/dist        ./packages/api/dist
COPY --from=builder --chown=node:node /app/packages/api/package.json ./packages/api/
COPY --from=builder --chown=node:node /app/packages/api/node_modules ./packages/api/node_modules

# Run as the built-in non-root node user
USER node

# Set cwd to the API package so that server.ts path resolution works:
#   resolve(process.cwd(), '../../.env')  =>  /app/.env
# In Docker, env vars are injected directly; dotenv silently no-ops if absent.
WORKDIR /app/packages/api

# Defaults for a container: listen on all interfaces so other containers (the UI's nginx) can
# reach the API. Publish the port on 127.0.0.1 only unless the API is meant to be public.
#
# NODE_ENV=production: the image never starts in development mode by accident. Development mode
# accepts a login with only a user id, imports any folder in the container, and skips the
# secret checks. The API then refuses to start without JWT_SECRET (32+ characters),
# NEO4J_PASSWORD, TEST_USER_EMAIL and TEST_USER_PASSWORD. docker-compose.yml with the example
# .env sets NODE_ENV=development on purpose, for this machine only.
ENV NODE_ENV=production \
    PORT=8741 \
    HOST=0.0.0.0

EXPOSE 8741

# 127.0.0.1, not localhost: busybox wget may resolve localhost to ::1 while the API listens on IPv4.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8741/health || exit 1

CMD ["node", "dist/server.js"]
