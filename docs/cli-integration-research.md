# CLI Integration Research

Reviewed on 2026-03-14.

This document records the current invocation guidance used by Squadron-AI for local agent CLIs and provider-backed execution paths. Adapter metadata in the app mirrors the summaries below.

## Codex

- Command shape: `codex exec [PROMPT]` for non-interactive execution, or `codex exec -` to read the prompt from stdin.
- Permissions: `--sandbox read-only|workspace-write|danger-full-access` and `--ask-for-approval untrusted|on-request|never`.
- Directory access: `-C <dir>` sets the working root and `--add-dir <dir>` grants extra writable directories.
- Skills and instructions: OpenAI documents Codex CLI support for `AGENTS.md`, skills, and MCP.
- Config: `~/.codex/config.toml`.
- Verified locally: `codex --help`, `codex exec --help`, and `codex mcp add --help`.
- Source: https://developers.openai.com/codex
- Note: The public OpenAI site exposes Codex CLI sections through the Codex docs experience, but the deep section URLs were not stable enough to rely on directly during this review. Flag-level details above were validated against the installed CLI.

## Claude Code

- Command shape: `claude -p "<prompt>"` for non-interactive execution.
- Structured output: `--output-format json` or `--output-format stream-json`.
- System prompting: `--system-prompt` and `--append-system-prompt`.
- Custom agents: `--agent <agent>` or inline `--agents <json>`.
- Permissions: `--permission-mode bypassPermissions|dontAsk|plan|acceptEdits|default` and `--dangerously-skip-permissions`.
- Directory access: `--add-dir <dir>`.
- Skills: slash commands under `.claude/commands/*.md` and `~/.claude/commands/*.md`.
- Config: `~/.claude/settings.json`, project `.claude/settings.json`, and `.claude/settings.local.json`.
- Verified locally: `claude --help`, `claude mcp --help`, and `claude agents --help`.
- Sources:
  - https://code.claude.com/docs/en/cli-reference
  - https://code.claude.com/docs/en/settings
  - https://code.claude.com/docs/en/slash-commands
  - https://code.claude.com/docs/en/iam

## GitHub Copilot CLI

- Command shape: `copilot -p "<prompt>"`.
- Permissions: `--allow-tool <tool>` for explicit grants and `--allow-all` / `--yolo` for low-friction approved runs.
- Directory access: current GitHub docs describe `/add-dir` and trusted-folder configuration.
- Custom agents: current docs describe `.github/agents/*.yaml`, `~/.copilot/agents/*.yaml`, and `copilot --agent <slug>`.
- Instructions and skills:
  - `AGENTS.md`
  - `.github/copilot-instructions.md`
  - `~/.copilot/instructions.md`
  - `.github/prompts/*.prompt.md`
  - `.github/skills/**/SKILL.md`
  - `~/.copilot/skills`
- Config: `~/.copilot/config.json`.
- Local status during review: `copilot` was not installed. Running `copilot --help` prompted for installation.
- Sources:
  - https://docs.github.com/en/copilot/using-github-copilot/using-github-copilot-in-the-command-line
  - https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot
  - https://docs.github.com/en/copilot/customizing-copilot/adding-personal-custom-instructions-for-github-copilot
- Note: Additional current GitHub docs search results were used to confirm trusted folders, `/add-dir`, reusable prompt files, `.github/skills`, and custom-agent invocation because those docs are spread across several moving pages.

## LangChain DeepAgents

- Command shape: `deepagents -n "<prompt>"`.
- Permissions: `--shell-allow-list <policy>` with `--auto-approve`.
- Project trust: `--trust-project-mcp`.
- Skills: `.deepagents/skills` and `~/.deepagents/skills`.
- Backends: configure model routing through backend config and environment variables.
- Local status during review: `deepagents` was not installed.
- Sources:
  - https://docs.langchain.com/oss/python/deepagents/cli/overview
  - https://docs.langchain.com/oss/python/deepagents/skills
  - https://docs.langchain.com/oss/python/deepagents/backends

## LM Studio

- Direct CLI shape: `lms chat <model> -p "<prompt>" -s "<system>" -y`.
- Confirmation bypass: `-y`.
- OpenAI-compatible API: LM Studio documents a local OpenAI-style API endpoint, commonly `http://localhost:1234/v1`.
- Local verification: `lms --help`, `lms chat --help`, and `lms server --help`.
- Sources:
  - https://lmstudio.ai/docs/cli
  - https://lmstudio.ai/docs/developer/openai-compat
  - https://lmstudio.ai/docs/app/api/headless

## Ollama

- Direct CLI shape: `ollama run <model> "<prompt>"`.
- Structured output: `--format json`.
- Tool approval bypass: `--experimental-yolo`.
- Host config: `OLLAMA_HOST`.
- Local verification: `ollama --help` and `ollama run --help`.
- Sources:
  - https://docs.ollama.com/api
  - https://docs.ollama.com/capabilities/tool-calling

## OpenRouter

- Base API: `https://openrouter.ai/api/v1`.
- Auth: `Authorization: Bearer <OPENROUTER_API_KEY>`.
- Typical extras: `HTTP-Referer` and title headers for app attribution.
- In Squadron: OpenRouter is treated as a backend for the LangChain DeepAgents adapter rather than as a standalone CLI.
- Source: https://openrouter.ai/docs/quickstart

## Local Environment Findings

- Installed and responding to help output: `codex`, `claude`, `ollama`, `lms`.
- Missing during review: `deepagents`.
- `copilot` was not installed; the binary prompted to install GitHub Copilot CLI instead of returning full help output.
