# Squadron-AI

## What this project is

Squadron-AI is a Bun monorepo for running an "AI company" from a single dashboard.

The product is centered on business goals rather than code tasks:

- define a company goal
- design an AI org chart with roles and reporting lines
- decompose the goal into a kanban board of issues
- track inbox escalations, milestones, risks, and handoffs
- monitor agent progress, traffic, utilization, and spend
- plug in bring-your-own local CLIs and provider-backed runtimes

The current MVP simulates execution cycles in the API layer. Adapter packages already model real CLI and provider integrations, but long-running live agent execution is not implemented yet.

## Stack

- Runtime: Bun + TypeScript
- API: Hono + SQLite
- Frontend: React + TypeScript + Vite
- UI: Tailwind + shadcn-style component layer
- Monorepo: Bun workspaces

## Key features

- AI company modeling with roles such as CEO, CTO, engineers, researchers, and marketers
- reporting-tree design for who manages whom
- goal intake that turns a business objective into a draft execution board
- kanban lanes for backlog, planning, in progress, review, blocked, and done
- inbox for milestone updates, approval requests, risks, and handoffs
- agent traffic and cost visibility
- adapter inventory for Codex, Claude Code, Copilot CLI, and LangChain/DeepAgents-style providers

## Important directories

- `apps/api/src/index.ts`
  API entrypoint. Exposes the dashboard and mutation endpoints.
- `apps/api/src/store.ts`
  SQLite-backed persistence, seed data, dashboard assembly, and execution-cycle updates.
- `apps/api/src/planner.ts`
  Goal-to-board planning logic and seeded issue generation.
- `apps/api/src/adapters.ts`
  Registers the available adapter packages for discovery.
- `apps/web/src/App.tsx`
  Main dashboard UI.
- `apps/web/src/lib/api.ts`
  Frontend API client.
- `packages/shared/src/index.ts`
  Shared types, zod schemas, dashboard contracts, and adapter guide types.
- `packages/agent-runtime/src/index.ts`
  Shared adapter interface, command discovery helpers, and prompt construction.
- `packages/adapter-claude-code/src/index.ts`
  Claude Code adapter metadata and execution preview logic.
- `packages/adapter-codex/src/index.ts`
  Codex adapter metadata and execution preview logic.
- `packages/adapter-copilot-cli/src/index.ts`
  Copilot CLI adapter metadata and execution preview logic.
- `packages/adapter-langchain/src/index.ts`
  Provider-backed adapter for DeepAgents-style orchestration plus OpenRouter, Ollama, and LM Studio guidance.
- `docs/cli-integration-research.md`
  Current CLI and provider research, flags, config paths, and source links.
- `data/squadron.sqlite`
  SQLite database used by the API.

## Architecture rules

- Keep provider and CLI integration logic inside `packages/*` adapter packages.
- Keep shared contracts in `packages/shared`; do not duplicate API types in app code.
- If adapter metadata changes, update both the shared types and the dashboard rendering.
- The app layer should consume adapter capabilities through the runtime interface, not by hard-coding vendor-specific behavior.
- If you add a new adapter:
  - create a new package under `packages/`
  - expose an `AgentAdapter`
  - register it in `apps/api/src/adapters.ts`
  - extend shared types and UI labels if needed

## Coding Standards

- Never create god files or classes, code should be modular and have distinct boundaries.
- Keep files small and focused.
- Always ensure there are no typescript errors in code produced.
- Less code is better!

## Frontend Standards

- Use tanstack/query for managing server state
- Use native fetch
- Never derive state with react hooks, use hooks intentionally
- Use Shadcn as a components library where possible
- URLs should always be stateful

## UI/UX Design Notes

- Squadron is the app itself, not a marketing site. Prefer product surfaces over landing-page patterns.
- Keep layouts sleek, modern, and minimal. Avoid unnecessary containers, nested cards, or decorative chrome.
- Default to dark, high-contrast UI with restrained accent color use.
- Prefer one strong primary action per area. Secondary information should stay visually quiet.
- Forms should usually stack vertically unless side-by-side inputs clearly improve scanning.
- Keep important screens, especially onboarding and setup flows, sized to fit the viewport on common laptop screens. Avoid tall layouts that force immediate page scrolling.
- If a dense step needs more room, prefer an internally scrolling panel or section rather than making the whole page taller than the viewport.
- Decorative graphics should support the composition, not sit behind every element. Use side-mounted or background visuals with low contrast.
- Background gradients and lighting should be full-bleed and never visibly stop at centered layout bounds.
- Favor clear spacing, strong typography, and deliberate hierarchy over adding more UI elements.
- For onboarding and setup flows, keep the page focused: concise framing, direct CTA, simple form.
- Wizard progress should read like breadcrumbs, not pills or badges. Use light text treatment and separators instead of putting every step in a bubble.
- Avoid labeling every conversational block or status chip if the layout already makes the context obvious.
- Keep user-facing copy short and functional. Remove explanatory filler that does not help the user decide or act.
- Prefer one centered primary column for first-run flows unless a second panel adds real utility.

## How to run

Install dependencies:

```bash
bun install
```

Run both apps:

```bash
bun run dev
```

Run only the frontend:

```bash
bun run dev:web
```

Run only the API:

```bash
bun run dev:api
```

Default local endpoints:

- Web: `http://localhost:5173`
- API: `http://localhost:8787`

## Useful commands

```bash
bun run typecheck
bun run lint
bun run build
bun run reset-db
```

## Data and execution notes

- The database is local SQLite at `data/squadron.sqlite`.
- `bun run reset-db` recreates the local database.
- The API is company-scoped. If no companies exist, the web app should start in company creation.
- Goal execution is still simulated in the API layer once a company and goal exist.
- Adapter discovery is real. Full autonomous external-agent execution is not yet wired through end to end.

## Working in this repo

- Prefer small, well-bounded changes.
- After code changes, run at least `bun run typecheck`.
- If you touch adapter invocation behavior or docs, update `docs/cli-integration-research.md`.
- If you change the dashboard payload shape, update both API and frontend consumers.
- Preserve the separation between:
  - app code in `apps/`
  - shared contracts in `packages/shared`
  - adapter/runtime logic in `packages/agent-runtime` and `packages/adapter-*`

## Current product framing

Squadron-AI is not a generic task tracker. It is an AI company operating system:

- users manage business goals, budgets, and governance
- agents represent roles in an org structure
- adapters let those roles run on different local CLIs or model providers
- the dashboard shows execution status, cost, and coordination from one place
