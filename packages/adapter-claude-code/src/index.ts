import {
  buildPromptUsageEstimate,
  buildExecutionPrompt,
  discoverCliAdapter,
  runCommand,
  type AgentAdapter,
} from "@squadron/agent-runtime";
import { estimateHourlyBurnUsd, type AdapterGuide } from "@squadron/shared";

const claudeCodeModels = ["claude-sonnet-4.6", "claude-opus-4.6"];
const claudeCodeDefaultModel = "claude-sonnet-4.6";

const claudeCodeGuide: AdapterGuide = {
  summary:
    "Claude Code supports non-interactive print mode, system prompts, custom agents, slash-command skills, MCP servers, and project or user settings files.",
  promptPassing:
    "Use `claude -p '<prompt>'` for one-shot execution or the streaming JSON input/output modes for structured orchestration.",
  systemPrompting:
    "Use `--system-prompt` or `--append-system-prompt`, and select custom agents with `--agent` or define them inline with `--agents`.",
  directoryAccess:
    "Grant tool access to extra workspaces with `--add-dir <dir>`. In `-p` mode Claude skips the trust dialog, so only run it in directories you already trust.",
  permissions:
    "Use `--permission-mode bypassPermissions|dontAsk|plan|acceptEdits|default`. `--dangerously-skip-permissions` bypasses all checks and is intended for isolated sandboxes.",
  skills:
    "Project and personal slash commands live under `.claude/commands/*.md` and `~/.claude/commands/*.md`. Claude also supports MCP servers and custom agents.",
  configLocation:
    "`~/.claude/settings.json`, project `.claude/settings.json`, and local `.claude/settings.local.json`.",
  examples: [
    {
      label: "Non-interactive JSON run",
      command:
        "claude -p '<prompt>' --output-format json --permission-mode bypassPermissions --add-dir <dir>",
    },
    {
      label: "Append a system prompt",
      command:
        "claude -p '<prompt>' --append-system-prompt '<system>' --agent reviewer",
    },
    {
      label: "Register an MCP server",
      command:
        "claude mcp add -e API_KEY=xxx my-server -- npx my-mcp-server",
    },
  ],
  docs: [
    {
      label: "Claude Code CLI reference",
      url: "https://code.claude.com/docs/en/cli-reference",
      sourceType: "official-doc",
    },
    {
      label: "Claude Code settings",
      url: "https://code.claude.com/docs/en/settings",
      sourceType: "official-doc",
    },
    {
      label: "Claude Code slash commands",
      url: "https://code.claude.com/docs/en/slash-commands",
      sourceType: "official-doc",
    },
    {
      label: "Claude CLI local help",
      url: null,
      sourceType: "local-help",
      note: "Validated print mode, permission modes, agents, system prompt flags, and MCP subcommands against the installed binary.",
    },
  ],
};

export const claudeCodeAdapter: AgentAdapter = {
  kind: "claude-code",
  label: "Claude Code",
  description: "Local Claude Code CLI tasks with budget-aware prompt packets.",
  executionMode: "cli",
  models: claudeCodeModels,
  defaultModel: claudeCodeDefaultModel,
  guide: claudeCodeGuide,
  discover: () =>
    discoverCliAdapter({
      kind: "claude-code",
      label: "Claude Code",
      commandLabel: "claude",
      executable: "claude",
      notes:
        "Uses the local Claude Code installation. Squadron can invoke documented non-interactive runs, custom agents, slash-command skills, and MCP workflows.",
      models: claudeCodeModels,
      defaultModel: claudeCodeDefaultModel,
      guide: claudeCodeGuide,
    }),
  async invokePrompt(input) {
    const model = input.model?.trim() || claudeCodeDefaultModel;
    const command = [
      "claude",
      "-p",
      input.prompt,
      "--model",
      model,
      "--output-format",
      "json",
      "--permission-mode",
      "bypassPermissions",
      "--add-dir",
      input.workingDirectory,
      "--tools",
      "",
    ];

    if (input.systemPrompt) {
      command.push("--system-prompt", input.systemPrompt);
    }

    if (input.jsonSchema) {
      command.push("--json-schema", JSON.stringify(input.jsonSchema));
    }

    const result = await runCommand({
      cmd: command,
      cwd: input.workingDirectory,
    });

    return {
      command,
      workingDirectory: input.workingDirectory,
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
      ...buildPromptUsageEstimate({
        adapterKind: "claude-code",
        model,
        prompt: input.prompt,
        systemPrompt: input.systemPrompt,
        jsonSchema: input.jsonSchema,
        outputText: result.stdout,
      }),
    };
  },
  async planExecution(context) {
    return {
      command: [
        "claude",
        "-p",
        buildExecutionPrompt(context),
        "--output-format",
        "json",
        "--permission-mode",
        "bypassPermissions",
        "--add-dir",
        process.cwd(),
      ],
      workingDirectory: process.cwd(),
      prompt: buildExecutionPrompt(context),
      notes:
        "Run Claude Code in print mode so Squadron can capture machine-readable output without an interactive session.",
      estimatedCostUsd:
        Math.max(context.issue.estimateHours, 1) *
        estimateHourlyBurnUsd(context.agent.budgetMonthlyUsd),
    };
  },
};
