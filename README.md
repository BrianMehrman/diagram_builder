# Diagram Builder

3D codebase visualization tool with interactive graph-based exploration.

## Overview

Diagram Builder is a developer tool that parses codebases, builds dependency graphs, and renders them as interactive 3D visualizations. It supports multi-format exports, real-time collaboration, and headless CLI operations for CI/CD integration.

## Architecture

This is a TypeScript monorepo with 5 packages:

- **`@diagram-builder/core`**: Shared library (IVM, layout engine, exporters)
- **`@diagram-builder/parser`**: Tree-sitter based parser (JS/TS support)
- **`@diagram-builder/api`**: REST API + WebSocket server (Express, Neo4j, Redis)
- **`@diagram-builder/cli`**: CLI tool for headless parsing and export
- **`@diagram-builder/ui`**: Web UI (Vite + React 19 + react-three-fiber)

## Prerequisites

| Tool | Version | Required For |
|------|---------|-------------|
| **Node.js** | 22.12+ or 24 LTS | Local development |
| **npm** | 10.0.0+ | All modes |
| **Docker Desktop** | Latest (Kubernetes enabled for k8s mode) | All modes |
| **Helm** | 3.x ([install](https://helm.sh/docs/intro/install/)) | `--mode=k8s` only |
| **kubectl** | 1.29+ ([install](https://kubernetes.io/docs/tasks/tools/)) | `--mode=k8s` only |

> **Node 24 on ARM Linux or Alpine:** `tree-sitter` has no ready-made build there and compiles during the install. Node 24 needs a newer C++ setting for it: `CXXFLAGS=-std=c++20 npm ci`. macOS, Windows and x64 Linux need nothing extra. The Docker images use Node 22.

## Quick Start

### 1. Clone and Install

```bash
git clone <repository-url>
cd diagram_builder
npm install
```

### 2. Set Up Environment

```bash
cp .env.example .env
# Edit .env with your configuration
```

#### Environment Variables

The application uses environment variables for configuration. `.env.example` is the template with every variable; copy it to `.env` and change the values. Set `NODE_ENV=production` for production (see the required variables below).

**Required Variables:**
- `JWT_SECRET` - Must be at least 32 characters (use a strong random string in production)
- `NEO4J_PASSWORD` - Password for Neo4j database. `docker compose` also uses it to create the Neo4j container's login, so set it once in `.env`. Production refuses `password123` and other well-known values, and a `JWT_SECRET` copied from an example file

**Required in production** (`NODE_ENV=production`): the API refuses to start, and names what is missing, without these.
Nothing falls back to a built-in default.
- `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` - The only login account. There are no real user accounts yet (follow-up story). Logging in with a bare `userId` is available only in development and test

**Optional Variables:**

| Category | Variable | Default | Description |
|----------|----------|---------|-------------|
| **Server** | `PORT` | `8741` | API server port |
| | `HOST` | `127.0.0.1`; all interfaces in production | Address the API listens on. Development needs no login, so keep it on this machine |
| | `NODE_ENV` | `development` | Environment: development\|production\|test |
| | `CORS_ORIGIN` | - | Allowed CORS origin (e.g., http://localhost:8742) |
| **Database** | `NEO4J_URI` | `bolt://localhost:7687` | Neo4j connection URI |
| | `NEO4J_USERNAME` | `neo4j` | Neo4j username (`NEO4J_USER` also works) |
| **Cache** | `REDIS_HOST` | `localhost` | Redis host |
| | `REDIS_PORT` | `6379` | Redis port |
| | `REDIS_PASSWORD` | - | Redis password (if required) |
| | `REDIS_DB` | `0` | Redis database number |
| | `REDIS_TTL` | `300` | Seconds a cached item lives when its caller gives no other lifetime |
| **Auth** | `JWT_EXPIRES_IN` | `24h` | Lifetime of new login tokens: seconds, or a number with `s`, `m`, `h` or `d`. A WebSocket also closes when its token expires |
| **Parser** | `MAX_REPO_SIZE_MB` | `500` | Largest Git clone allowed (`.git` included). A bigger clone is removed and the import fails; it cannot stop the download itself |
| | `IMPORT_CONCURRENCY` | `2` | Imports that run at once in one API process; the rest wait, shown as pending |
| | `IMPORT_LEASE_SECONDS` | `30` | Each API process renews a lease on its imports; one whose lease ran out (the process is gone) is marked failed so Retry works |
| | `MAX_FILE_COUNT` | `10000` | Max files per repository |
| | `MAX_FILE_SIZE_MB` | `10` | Max individual file size |
| | `PARSE_TIMEOUT_MS` | `300000` | Parser timeout (5 minutes). Each import is parsed in a child process that is killed when this passes; the codebase is then marked failed |
| | `HISTORY_WINDOW_DAYS` | `365` | Days of Git history used for the churn indicators (cranes, Change Frequency height). Git URL imports clone only this window, without file contents. `0` turns history off |
| | `HISTORY_MAX_COMMITS` | `5000` | Newest commits read for churn |
| | `HISTORY_TIMEOUT_MS` | `30000` | Reading history gives up after this long; the import still succeeds, without churn data |
| **Security** | `ENABLE_SECRET_SCANNING` | `true` | Scan what an import reads for secrets (cloud, Git and Slack tokens, private keys, quoted passwords and API keys, random strings) before it is parsed. That is the source files in the graph and `package.json`; not `.env`, YAML or other files, ignored folders, files over `MAX_FILE_SIZE_MB`, or Git history. It finds known patterns only |
| | `SECRET_ACTION` | `warn` | `warn`: log file, line and kind, never the value (in the CLI, with `--verbose`), and import unchanged. `redact`: replace the value with `[REDACTED]` before parsing, so it is not stored. `fail`: refuse the import; the codebase is marked failed with the file and line |
| | `RATE_LIMIT_ENABLED` | `true` | Enable API rate limiting |
| | `RATE_LIMIT_MAX_REQUESTS` | `100` in production, `10000` elsewhere | Max requests per window per address. A value you set applies everywhere. Over the limit: `429` with an RFC 7807 body |
| | `AUTH_RATE_LIMIT_MAX_REQUESTS` | `10` in production, `1000` elsewhere | Login attempts per window per address |
| | `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window (1 minute) |
| | `TRUST_PROXY` | none (trusts no proxy) | Proxies in front of the API: a count (`1` for nginx or an ingress) or an address list. Set it behind a proxy, or every user shares one rate limit. `true` is refused |
| | `ALLOWED_GIT_HOSTS` | `github.com,gitlab.com,bitbucket.org` | Hosts imports may clone from. HTTPS only; matched exactly (never by suffix); no SSH, no credentials in the URL. Add a self-hosted server here |
| | `LOCAL_IMPORT_ROOTS` | none | Folders local imports may read, comma-separated. Checked after resolving symbolic links, on whole path segments. Empty: no local imports in production, any folder in development and test |
| **Logging** | `LOG_LEVEL` | `info` | Log level: debug\|info\|warn\|error |

**Sample data:** development and test servers seed three sample workspaces, repositories, viewpoints and exports at startup. Production never seeds them. To remove them from a database that already has them, run this in Neo4j (cypher-shell or the browser):

```cypher
MATCH (r:Repository) WHERE r.id IN ['repo-sample-javascript', 'repo-sample-typescript', 'repo-sample-multilang']
OPTIONAL MATCH (r)-[:CONTAINS*]->(n)
DETACH DELETE n, r;
MATCH (n) WHERE n.id IN [
  'default-workspace', 'multi-repo-workspace', 'collab-workspace',
  'viewpoint-overview-js', 'viewpoint-detailed-ts', 'viewpoint-collab',
  'export-plantuml-1', 'export-mermaid-1', 'export-png-1'
]
DETACH DELETE n;
```

**Port Configuration:**
- See [PORT-CONFIGURATION.md](./PORT-CONFIGURATION.md) for standard port assignments

### 3. Start Services

Diagram Builder supports three deployment modes via `--mode` flag:

#### Local Mode (default) — Node.js processes + Docker Compose infra

```bash
./scripts/init.sh              # or: ./scripts/init.sh --mode=local
```

Starts Neo4j + Redis via Docker Compose, seeds the database, then starts the API (port 8741) and UI (port 8742) as Node.js processes.

#### Docker Mode — full Docker Compose stack

```bash
./scripts/init.sh --mode=docker
```

Starts all services including the API and UI in Docker containers, plus the full observability stack (Grafana, Jaeger, Prometheus). It needs a `.env` file (`cp .env.example .env`) and stops with a message if there is none.

- Open the UI at http://localhost:8742. The UI container serves the built app and forwards `/api` and `/socket.io` to the API container, so the browser only talks to that one address.
- The built UI always asks you to sign in. With the default `.env` (`NODE_ENV=development`) use `test@example.com` / `testpassword123`. With `NODE_ENV=production`, set `JWT_SECRET` (32+ characters), `TEST_USER_EMAIL` and `TEST_USER_PASSWORD` in `.env` first and sign in with those; the tab forgets the sign-in on reload.
- The API seeds the sample data itself when it starts (development only), so there is no separate seed step.
- **Local-folder imports** read the *container's* file system, not your machine's. A host folder is not visible unless you mount it (a volume on the `api` service) and, in production, list it in `LOCAL_IMPORT_ROOTS`. Git URL imports work as they are (the image contains `git`).
- Neo4j is pinned to one version in `docker-compose.yml` and `.github/workflows/ci.yml`. Neo4j cannot open a store written by a newer version, so move the version on purpose, in both files.

#### Kubernetes Mode — Helm deploy to Docker Desktop

```bash
./scripts/init.sh --mode=k8s
```

Deploys the full stack to Docker Desktop Kubernetes via Helm, then sets up port forwarding to localhost. Requires Kubernetes enabled in Docker Desktop and Helm installed.

#### Stop Services

```bash
./scripts/stop.sh --mode=local    # Stop local dev environment
./scripts/stop.sh --mode=docker   # Stop full Docker stack
./scripts/stop.sh --mode=k8s      # Uninstall from Kubernetes
```

#### Manual Start

```bash
# Start Neo4j and Redis
docker compose --profile infra up -d

# Seed database
cd packages/api && npx tsx src/database/seed-db.ts && cd ../..

# Start development servers
npm run dev
```

### 4. Access the Application

Once the services are running:

- **UI**: http://localhost:8742
- **API**: http://localhost:8741
- **Neo4j Browser**: http://localhost:7474

### 5. Observability (Docker/K8s modes)

When running with `--mode=docker` or `--mode=k8s`, the full observability stack is available:

| Service | URL | Default Credentials |
|---------|-----|---------------------|
| **Grafana** | http://localhost:8743 | admin / admin |
| **Jaeger** | http://localhost:16686 | — |
| **Prometheus** | http://localhost:9090 | — |

**Grafana**: The "Diagram Builder — API Overview" dashboard is pre-provisioned. It shows HTTP request rate, latency percentiles, error rates, WebSocket sessions, cache hit/miss, and DB query duration.

**Jaeger**: Use the trace search to find traces by service (`diagram-builder-api`). Correlate with log output using the `trace_id` field in structured logs.

**Prometheus**: Query raw metrics or explore the pre-configured dashboards in Grafana.

## Building Docker Images

Both application services have multi-stage Dockerfiles. Run all commands from the **monorepo root** — the full workspace is the build context.

```bash
# API (node:22.24.0-alpine3.25 runtime, ~node + dist only)
docker build -f docker/api/Dockerfile -t diagram-builder-api:local .

# UI (nginx:1.27-alpine3.21 runtime, serves Vite output)
docker build -f docker/ui/Dockerfile -t diagram-builder-ui:local .
```

**Verify the API image:**
```bash
# Container should start and /health should return 200
docker run --rm -p 127.0.0.1:8741:8741 \
  -e NODE_ENV=development \
  -e JWT_SECRET=dev-secret-at-least-32-chars-long \
  -e NEO4J_URI=bolt://host.docker.internal:7687 \
  -e NEO4J_USERNAME=neo4j \
  -e NEO4J_PASSWORD=password123 \
  -e REDIS_HOST=host.docker.internal \
  diagram-builder-api:local
```

**Scan for vulnerabilities (requires [trivy](https://trivy.dev) or Docker Scout):**
```bash
trivy image --severity HIGH,CRITICAL diagram-builder-api:local
trivy image --severity HIGH,CRITICAL diagram-builder-ui:local

# Or with Docker Scout
docker scout cves diagram-builder-api:local
docker scout cves diagram-builder-ui:local
```

**Development Mode:**
- Authentication is **optional** in development (both UI and API)
- Click "Skip Login" button to bypass authentication
- A default workspace will be auto-created on first visit
- Or use test credentials: `test@example.com` / `testpassword123`

> **Note**: In production, authentication will be required for all endpoints.

## Command Line

`diagram-builder parse <source> -o <file>` parses a folder or a Git repository without the web app and writes its graph, or an export of it. Build first with `npm run build`, then run `node packages/cli/dist/index.js` (or `diagram-builder` once the package is linked).

```bash
diagram-builder parse ./my-project -o graph.json
diagram-builder parse ./my-project -o diagram.svg
diagram-builder parse https://github.com/developit/mitt.git -o mitt.mmd
diagram-builder parse ./my-project -o out.txt --format plantuml
```

- **Formats:** `json` (the graph itself), `plantuml` (`.puml`), `mermaid` (`.mmd`), `drawio`, `gltf`, `svg`, `png`. `--format` wins; otherwise the file extension decides. An unknown format is an error that lists the choices.
- **Source:** any folder on your machine, or an HTTPS Git URL on an allowed host (`github.com`, `gitlab.com`, `bitbucket.org`, or `ALLOWED_GIT_HOSTS`). `--branch <name>` picks a branch. For a private repository, put an access token in `DIAGRAM_BUILDER_GIT_TOKEN`; it is never printed.
- **PNG** needs `puppeteer`, which is not installed with the CLI: `npm install puppeteer`.
- **Failures** print one `Error: ...` line, exit with code 1 and leave no output file (an existing file is not replaced). `--verbose` shows the parser's log lines and, for unexpected errors, the stack trace.

## City or Garden

The same codebase can be shown as a city (Architect) or as a garden (Gardener). Use the buttons in the top bar or press `S`. Everything stays in its place, so you keep your view and your selection. The choice is in the address and is remembered in the browser. In Fly mode `S` moves back instead.

### Inside a class

Fly close to a class (or search for one of its methods) and its walls fade out while its methods come into view: in the city, a room for each method with the method's name on it; in the garden, a cluster of leaves for each method, with its name. Only the structures near the camera show this, so a large codebase costs no more. Click a room or a cluster to select the method, double-click it to fly to it. With a method selected the city is dimmed as if its class were selected. An interface shows a room or a cluster for each method name it has (there are no method nodes behind them, so a click, a double-click or the pointer on one means the interface itself). `X` (X-Ray) makes every structure of the city see-through, at any distance, and draws the outline of each at its real size, so you can still tell them apart; the nearest structures (at most 12, within 60) also show their rooms or leaf clusters from outside. A see-through structure can still be clicked. In the garden the leaves (and the blossoms for nested types) go faint and the branches stay; on the roofs of the city the tiers of nested types go faint and keep an outline.

## Finding Connections

A large codebase has more calls and imports than anybody can read. The **Edges** section of the Tools panel decides which are drawn, the same in the city and the garden:

- **Calls, Imports, Inheritance**: one switch each, also for the connections of the selected node. Imports and inheritance run underground, so switch that layer on to see all of them.
- **Both, Uses, Used by**: for the selected node, everything, only what it uses, or only what uses it.
- **Path**: only connections with at least one end in a path that contains the text, for example `packages/api`. When few calls are left (at most 100), they also show from farther away, except at the widest zoom (LOD 1).
- **Hide test files** and **Hide uncertain calls** (calls the parser matched by name only).

While a filter is on, a button below the search box says so and clears it. A filter never moves a building. It is in the address, in the link of `⌘⇧S` and in saved viewpoints; the browser does not remember it for the next visit.

To find one connection, press `⌘K` and type its two ends: `parser -> logger`, `runQuery ->` (what it uses) or `-> store.ts` (what uses it). The one you choose stands out, also when the filter hides it, until you select something else. In the detail panel, long lists of calls open in full and can be searched.

## City Indicators

The Atmosphere and Building Height controls need data from the import. A control is disabled, with the reason shown, when the loaded codebase has none:

| Control | Needs |
|---|---|
| Cranes, Change Frequency height | Git history: a Git URL, or a folder inside a Git repository (a subfolder works), with at least two commits in the last `HISTORY_WINDOW_DAYS` |
| Lighting | An lcov report (`lcov.info`, for example `coverage/lcov.info`, also one per package in a monorepo) inside the imported folder or repository |
| Deprecated | `@deprecated` tags in TypeScript or JavaScript doc comments (read on every import) |
| Smog | Nothing extra (complexity) |

In the garden the same controls are called New growth (Cranes), Fireflies (Lighting), Deprecated and Withering (Smog).

A codebase imported before this data existed must be imported again.

## 3D Canvas Navigation

The 3D visualization canvas supports two navigation modes that you can toggle between:

### Control Modes

Press **'C'** to toggle between control modes. The current mode is displayed in the HUD (heads-up display) in the top-left corner.

#### Orbit Mode (Default) 🔄

Best for examining specific areas of the graph from different angles.

- **Left Click + Drag**: Rotate camera around the center point
- **Right Click + Drag**: Pan (move sideways/up/down)
- **Scroll Wheel**: Zoom in/out
- **Zoom Range**: 0.1 to 5000 units
- Near a building the zoom is gentler and the camera does not clip through walls (see Fly Mode)

#### Fly Mode ✈️

Best for navigating through the graph like a flight simulator.

- **W**: Move forward
- **S**: Move backward
- **A**: Strafe left
- **D**: Strafe right
- **R**: Move up
- **F**: Move down
- **Mouse**: Look around
- A flight (double-click, search, Home) turns the camera toward its target too; after it you steer freely
- **Speed**: 50 units per second over the city; close to a building the speed (and the near plane) shrink smoothly, down to 3 inside one, so a small room is walkable. Beyond 25 units from every structure the camera is exactly as before

### HUD (Heads-Up Display)

The HUD shows real-time information:
- **FPS**: Frame rate
- **Camera**: Current camera position (x, y, z)
- **Target**: Camera target point (orbit mode)
- **LOD**: Level of detail (affects visible node count)
- **Controls**: Current control mode (Orbit 🔄 or Fly ✈️)
- **Nodes**: Visible nodes / Total nodes
- **Selected Node**: Details of selected node (if any)

### Tips

- **Auto-Fit**: When a graph loads, the camera automatically positions itself to show all nodes
- **Toggle Controls**: Press 'C' anytime to switch between orbit and fly modes
- **Large Graphs**: Use fly mode to navigate through dense node clusters
- **Detailed Inspection**: Switch to orbit mode to rotate around specific nodes

## Project Structure

```
diagram-builder/
├── packages/
│   ├── core/           # Shared library
│   ├── parser/         # Parser engine
│   ├── api/            # REST API + WebSocket
│   ├── cli/            # CLI tool
│   └── ui/             # Web UI
├── .github/            # CI/CD workflows
├── .vscode/            # VS Code settings
├── docker-compose.yml  # Local development services
├── tsconfig.json       # Shared TypeScript config
├── eslint.config.js    # ESLint configuration
└── package.json        # Root workspace config
```

## Development Workflow

### Running Tests

```bash
# Run all unit tests
npm test

# Run tests for specific package
npm test --workspace=@diagram-builder/core

# Run the live database tests in a throwaway Neo4j (needs Docker)
npm run test:neo4j

# Run E2E tests (Playwright; before a push; CI does not run them)
npm run test:e2e

# Run E2E tests with UI
npm run test:e2e:ui

# Run E2E tests in headed mode
npm run test:e2e:headed

# Debug E2E tests
npm run test:e2e:debug

# Start two built Docker images in production mode and sign in (as CI does)
./scripts/smoke-docker.sh <api image> <ui image>

# Measure load time and frame rate of a workspace (API and UI must be running)
npm run perf -- <workspaceId> --min-fps=60
```

**E2E Test Setup:**
- Playwright automatically starts all required services via `./scripts/init.sh`
- Tests run against the full stack (UI, API, Neo4j, Redis)
- Five journeys; see `tests/README.md` before you add one
- Services are reused if already running for faster test execution

### Type Checking

```bash
# Check all packages
npm run type-check
```

### Linting

```bash
# Lint all packages
npm run lint

# Auto-fix issues
npm run lint -- --fix
```

### Formatting

```bash
# Format all files
npm run format

# Check formatting
npm run format:check
```

### Building

```bash
# Build all packages
npm run build

# Build specific package
npm run build --workspace=@diagram-builder/api
```

## Docker Services

Every port `docker-compose.yml` publishes (Neo4j, Redis, API, UI, and the observability tools) is bound to `127.0.0.1`, so only this machine can reach it. Redis has no password and Neo4j's is in `.env`; do not publish them on other interfaces.

The API image defaults to `NODE_ENV=production`. The example `.env` sets `NODE_ENV=development`, which is what `docker compose` uses on this machine; a `.env` without it starts the container in production and needs the production variables above.

### Neo4j

- **URL**: http://localhost:7474
- **Bolt**: bolt://localhost:7687
- **Credentials**: neo4j / the `NEO4J_PASSWORD` in `.env` (`password123` in `.env.example`). Neo4j applies it when it creates the database: to change it for an existing data volume, change it in Neo4j first (`ALTER CURRENT USER SET PASSWORD FROM ... TO ...`), then in `.env`.

### Redis

- **Host**: localhost
- **Port**: 6379

### Commands

```bash
# Start services
docker compose up -d

# Stop services
docker compose down

# View logs
docker compose logs -f

# Reset data
docker compose down -v
```

## Architecture Guidelines

**Critical Rules** (from `docs/project-context.md`):

1. **State Management**: Zustand ONLY (NO Redux, NO Context API)
2. **Organization**: Feature-based (NOT type-based)
3. **Neo4j Naming**:
   - Node labels: PascalCase (`:Repository`, `:File`)
   - Properties: camelCase (`fileName`, `lineCount`)
   - Relationships: UPPER_SNAKE_CASE (`:CONTAINS`, `:DEPENDS_ON`)
4. **Error Format**: RFC 7807 for ALL API errors
5. **Authentication**: JWT everywhere (REST, WebSocket, CLI)
6. **Tests**: Co-located with source files (`.test.ts` suffix)
7. **TypeScript**: Strict mode (NO `any` types)

## Documentation

### Quick Navigation

- 📖 **[Architecture](/docs/architecture.md)** - System design, technology stack, and architectural decisions
- 📋 **[Product Requirements](/docs/prd.md)** - Features, user stories, and acceptance criteria
- 📊 **[Sprint Status](/docs/sprints/sprint-status.yaml)** - Current epic and story progress
- 📝 **[Planning Guide](/PLANNING.md)** - How documentation is organized and where to find things
- 🤖 **[LLM Instructions](/CLAUDE.md)** - Context loading guide for AI assistants

### Implementation Artifacts

All epics and stories are documented in `docs/epics/`:
- **Epic 3**: Parser Package (`3-*.md`)
- **Epic 4**: API Package (`4-*.md`)
- **Epic 5**: UI Package (`5-*.md`)
- **Epic 5.5**: Foundation Cleanup (`5.5-*.md`)

### Key Project Context

For a deep dive into project history, conventions, and lessons learned:
- 🔍 **[Project Context](/docs/project-context.md)** - Comprehensive project guide
- 📚 **[Story files](/docs/epics)** - Requirements and task lists for each story, by epic

## CI/CD

GitHub Actions workflows:

- **`.github/workflows/ci.yml`**: TypeScript checks, linting, testing, building
- **`.github/workflows/docker.yml`**: builds both Docker images on pushes to main, tags and pull requests. Nothing is pushed to a registry.
- **`.github/workflows/ci.yml`** also runs `npm audit` on production dependencies and fails on a critical advisory

## VS Code

Recommended extensions (`.vscode/extensions.json`):

- ESLint
- Prettier
- TypeScript
- Tailwind CSS

Debug configurations available in `.vscode/launch.json`.

## License

TBD
