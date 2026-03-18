# Squadron-AI

Squadron-AI is a Bun monorepo for running an "AI company" from one dashboard.

It combines:

- org design for AI roles and reporting lines
- goal-driven kanban generation and execution cycles
- a shared inbox for approvals, risks, and milestone updates
- per-agent traffic and cost visibility
- bring-your-own-agent adapters for local CLIs and provider-backed runtimes

## Screenshots

<p>
  <a href="docs/images/Squadron_1.webp">
    <img src="docs/images/Squadron_1.webp" alt="Squadron AI overview screenshot" width="360" />
  </a>
  <a href="docs/images/Squadron_2.webp">
    <img src="docs/images/Squadron_2.webp" alt="Squadron AI workflow screenshot" width="360" />
  </a>
</p>

## Stack

- Runtime: Bun + TypeScript
- Frontend: React + TypeScript + Vite
- UI: Tailwind + shadcn-style component layer
- Backend: Hono + SQLite
- Monorepo: Bun workspaces

## Workspace Layout

```text
apps/
  api/                   Bun API, SQLite store, goal planner, execution cycle logic
  web/                   React dashboard
packages/
  shared/                Shared contracts and zod schemas
  agent-runtime/         Adapter interfaces and command discovery helpers
  adapter-claude-code/   Claude Code integration package
  adapter-codex/         Codex integration package
  adapter-copilot-cli/   GitHub Copilot CLI integration package
  adapter-langchain/     Provider-backed LangChain/DeepAgents integration package
```

## Current MVP

- Seeds Squadron-AI with a sample company, org tree, goal, issues, and inbox items
- Lets you add new roles to the org chart
- Lets you create a new company goal
- Generates a board from the goal and current org
- Advances execution in cycles and updates issue status, inbox messages, and spend
- Detects installed agent runtimes and shows adapter readiness

## Run It

```bash
bun install
bun run dev
```

Endpoints:

- Web: `http://localhost:5173`
- API: `http://localhost:8787`

## Useful Commands

```bash
bun run dev:web
bun run dev:api
bun run typecheck
bun run lint
bun run build
bun run reset-db
```

## Notes

- SQLite lives in `data/squadron.sqlite`
- The current execution flow prepares adapter packages and runtime discovery, but still simulates board execution inside the API rather than launching long-running external agent processes
- Adapter support is intentionally split into separate packages so each integration can evolve independently without coupling the app layer to CLI/provider specifics
- CLI invocation research for Codex, Claude Code, Copilot CLI, DeepAgents, LM Studio, Ollama, and OpenRouter lives in `docs/cli-integration-research.md`
