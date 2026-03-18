import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildPromptUsageEstimate,
  buildExecutionPrompt,
  discoverCliAdapter,
  runCommand,
  type AgentAdapter,
} from "@squadron/agent-runtime";
import { estimateHourlyBurnUsd, type AdapterGuide } from "@squadron/shared";

const codexModels = [
  "gpt-5.4",
  "gpt-5.3-codex",
  "gpt-5.2-codex",
  "gpt-5.1-codex",
  "gpt-5.1-codex-mini",
  "gpt-5-codex",
];
const codexDefaultModel = "gpt-5.4";

const codexGuide: AdapterGuide = {
  summary:
    "OpenAI Codex CLI supports interactive and non-interactive execution, sandboxing, approval policies, AGENTS.md instructions, skills, and MCP server registration.",
  promptPassing:
    "Use `codex exec [PROMPT]` for one-shot runs or pass `-` and stream the prompt on stdin for larger execution packets.",
  systemPrompting:
    "Use repository instructions in `AGENTS.md` and config overrides via `-c key=value`; the reviewed CLI help did not expose a dedicated `--system-prompt` flag for `exec`.",
  directoryAccess:
    "Set the working root with `-C <dir>` and grant extra writable directories with `--add-dir <dir>`.",
  permissions:
    "Use `--sandbox read-only|workspace-write|danger-full-access` plus `--ask-for-approval untrusted|on-request|never`. `--dangerously-bypass-approvals-and-sandbox` should only run inside an external sandbox.",
  skills:
    "Codex documents repo-level `AGENTS.md`, reusable skills, and MCP connections via `codex mcp add`.",
  configLocation:
    "`~/.codex/config.toml` for profiles and defaults, plus repo-local `AGENTS.md` instructions.",
  examples: [
    {
      label: "Non-interactive exec",
      command:
        "printf '%s' '<prompt>' | codex exec - -a never -s workspace-write -C <dir> --add-dir <dir>",
    },
    {
      label: "Config override",
      command:
        "codex exec '<prompt>' -C <dir> -c model='\"gpt-5-codex\"' -c shell_environment_policy.inherit=all",
    },
    {
      label: "Register an MCP server",
      command:
        "codex mcp add docs-server --url https://example.com/mcp",
    },
  ],
  docs: [
    {
      label: "Codex CLI overview",
      url: "https://developers.openai.com/codex",
      sourceType: "official-doc",
      note: "Use the Codex CLI sections for command-line options, non-interactive mode, AGENTS.md, skills, MCP, and security.",
    },
    {
      label: "codex --help",
      url: null,
      sourceType: "local-help",
      note: "Validated sandbox, approval, directory, and model flags against the installed CLI.",
    },
    {
      label: "codex exec --help",
      url: null,
      sourceType: "local-help",
      note: "Validated non-interactive prompt passing, stdin support, JSON output, and workspace flags.",
    },
    {
      label: "codex mcp add --help",
      url: null,
      sourceType: "local-help",
      note: "Validated MCP registration for stdio and HTTP servers plus environment-variable support.",
    },
  ],
};

export const codexAdapter: AgentAdapter = {
  kind: "codex",
  label: "Codex",
  description: "Codex CLI planning and task execution previews.",
  executionMode: "cli",
  models: codexModels,
  defaultModel: codexDefaultModel,
  guide: codexGuide,
  discover: () =>
    discoverCliAdapter({
      kind: "codex",
      label: "Codex",
      commandLabel: "codex",
      executable: "codex",
      notes:
        "Uses the local Codex CLI installation. Squadron can hand off non-interactive prompt packets with sandbox and approval settings that match the official CLI.",
      models: codexModels,
      defaultModel: codexDefaultModel,
      guide: codexGuide,
    }),
  async invokePrompt(input) {
    const model = input.model?.trim() || codexDefaultModel;
    const tempDirectory = mkdtempSync(join(tmpdir(), "squadron-codex-"));
    const outputPath = join(tempDirectory, "onboarding-output.json");
    const schemaPath = input.jsonSchema
      ? join(tempDirectory, "onboarding-schema.json")
      : null;

    if (schemaPath) {
      writeFileSync(schemaPath, JSON.stringify(input.jsonSchema, null, 2));
    }

    const prompt = input.systemPrompt
      ? `${input.systemPrompt}\n\n${input.prompt}`
      : input.prompt;
    const command = [
      "codex",
      "exec",
      prompt,
      "-m",
      model,
      "-C",
      input.workingDirectory,
      "-s",
      "read-only",
      "--skip-git-repo-check",
      "--add-dir",
      input.workingDirectory,
      "-o",
      outputPath,
    ];

    if (schemaPath) {
      command.push("--output-schema", schemaPath);
    }

    try {
      const result = await runCommand({
        cmd: command,
        cwd: input.workingDirectory,
      });
      const fileOutput = (() => {
        try {
          return readFileSync(outputPath, "utf8").trim();
        } catch {
          return "";
        }
      })();
      const outputText = fileOutput || result.stdout;

      return {
        command,
        workingDirectory: input.workingDirectory,
        exitCode: result.exitCode,
        stdout: outputText,
        stderr: result.stderr,
        ...buildPromptUsageEstimate({
          adapterKind: "codex",
          model,
          prompt: input.prompt,
          systemPrompt: input.systemPrompt,
          jsonSchema: input.jsonSchema,
          outputText,
        }),
      };
    } finally {
      rmSync(tempDirectory, { force: true, recursive: true });
    }
  },
  async planExecution(context) {
    return {
      command: [
        "codex",
        "exec",
        buildExecutionPrompt(context),
        "-s",
        "workspace-write",
        "-C",
        process.cwd(),
        "--add-dir",
        process.cwd(),
      ],
      workingDirectory: process.cwd(),
      prompt: buildExecutionPrompt(context),
      notes:
        "Pipe the generated prompt packet to `codex exec -` so Squadron can run Codex non-interactively inside the selected workspace.",
      estimatedCostUsd:
        Math.max(context.issue.estimateHours, 1) *
        estimateHourlyBurnUsd(context.agent.budgetMonthlyUsd),
    };
  },
};
