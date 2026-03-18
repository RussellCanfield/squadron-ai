import {
  buildPromptUsageEstimate,
  buildExecutionPrompt,
  commandExists,
  runCommand,
  type AgentAdapter,
} from "@squadron/agent-runtime";
import { estimateHourlyBurnUsd, type AdapterGuide } from "@squadron/shared";

const copilotCliModels = [
  "gpt-5.4",
  "gpt-5.3-codex",
  "gpt-5.2-codex",
  "gpt-5.1-codex",
  "gpt-5.1-codex-mini",
  "gpt-5-codex",
  "claude-sonnet-4.6",
  "claude-opus-4.6",
];
const copilotCliDefaultModel = "gpt-5.4";

const copilotCliGuide: AdapterGuide = {
  summary:
    "GitHub Copilot CLI accepts non-interactive prompts, supports custom agents, repo or personal instructions, reusable prompt files, and project skills.",
  promptPassing:
    "Use `copilot -p '<prompt>'` for non-interactive execution. Current GitHub docs also describe `copilot --agent <slug>` for invoking a configured custom agent.",
  systemPrompting:
    "Copilot relies on agent definitions, repository instructions, personal instructions, and reusable prompt files rather than a dedicated `--system-prompt` flag in the reviewed docs.",
  directoryAccess:
    "GitHub’s current Copilot CLI docs describe `/add-dir` and trusted-folder configuration so the CLI can operate across approved workspaces.",
  permissions:
    "Use `--allow-tool <tool>` to grant specific capabilities or `--allow-all` / `--yolo` to skip repeated permission prompts in approved environments.",
  skills:
    "Repository skills live under `.github/skills/**/SKILL.md`; prompt files live under `.github/prompts/*.prompt.md`; instructions come from `AGENTS.md`, `.github/copilot-instructions.md`, and `~/.copilot/instructions.md`.",
  configLocation:
    "`~/.copilot/config.json`, `~/.copilot/instructions.md`, `~/.copilot/skills`, plus repo files such as `AGENTS.md`, `.github/copilot-instructions.md`, `.github/prompts`, `.github/skills`, and `.github/agents`.",
  examples: [
    {
      label: "Non-interactive run",
      command:
        "copilot -p '<prompt>' --allow-tool shell --allow-tool write",
    },
    {
      label: "Low-friction execution",
      command:
        "copilot -p '<prompt>' --allow-all",
    },
    {
      label: "Invoke a custom agent",
      command:
        "copilot --agent staff-engineer -p '<prompt>'",
    },
  ],
  docs: [
    {
      label: "GitHub Copilot CLI docs",
      url: "https://docs.github.com/en/copilot/using-github-copilot/using-github-copilot-in-the-command-line",
      sourceType: "official-doc",
    },
    {
      label: "Repository custom instructions",
      url: "https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot",
      sourceType: "official-doc",
    },
    {
      label: "Personal custom instructions",
      url: "https://docs.github.com/en/copilot/customizing-copilot/adding-personal-custom-instructions-for-github-copilot",
      sourceType: "official-doc",
    },
    {
      label: "Current GitHub docs search review",
      url: null,
      sourceType: "official-doc",
      note: "Validated `/add-dir`, `trusted_folders`, custom agents, `AGENTS.md`, reusable prompt files, and `.github/skills` from current official docs search results on 2026-03-14.",
    },
  ],
};

export const copilotCliAdapter: AgentAdapter = {
  kind: "copilot-cli",
  label: "Copilot CLI",
  description: "GitHub CLI Copilot task handoff and discovery.",
  executionMode: "cli",
  models: copilotCliModels,
  defaultModel: copilotCliDefaultModel,
  guide: copilotCliGuide,
  async discover() {
    const hasCopilot = await commandExists("copilot");

    if (!hasCopilot) {
      return {
        kind: "copilot-cli",
        label: "Copilot CLI",
        available: false,
        status: "missing",
        command: "copilot",
        version: null,
        notes:
          "GitHub Copilot CLI is not installed locally. Squadron now tracks the documented `copilot` command, custom-agent paths, and permissions model for when it is added.",
        executionMode: "cli",
        models: copilotCliModels,
        defaultModel: copilotCliDefaultModel,
        guide: copilotCliGuide,
      };
    }

    const versionResult = await runCommand(["copilot", "--version"]);
    const versionOutput = [versionResult.stdout, versionResult.stderr]
      .filter(Boolean)
      .join("\n")
      .trim();
    const installShimDetected = versionOutput.includes(
      "Cannot find GitHub Copilot CLI",
    );

    if (installShimDetected) {
      return {
        kind: "copilot-cli",
        label: "Copilot CLI",
        available: false,
        status: "missing",
        command: "copilot",
        version: null,
        notes:
          "A local `copilot` shim is present, but the GitHub Copilot CLI itself is not installed yet. Install the real CLI before enabling Squadron handoffs.",
        executionMode: "cli",
        models: copilotCliModels,
        defaultModel: copilotCliDefaultModel,
        guide: copilotCliGuide,
      };
    }

    return {
      kind: "copilot-cli",
      label: "Copilot CLI",
      available: true,
      status: "ready",
      command: "copilot",
      version:
        versionResult.exitCode === 0
          ? versionOutput.split("\n")[0] || "copilot installed"
          : "copilot installed",
      notes:
        "GitHub Copilot CLI detected. Squadron can target the documented non-interactive prompt mode, custom agents, instructions, and project skills.",
      executionMode: "cli",
      models: copilotCliModels,
      defaultModel: copilotCliDefaultModel,
      guide: copilotCliGuide,
    };
  },
  async invokePrompt(input) {
    const model = input.model?.trim() || copilotCliDefaultModel;
    const prompt = input.systemPrompt
      ? `${input.systemPrompt}\n\n${input.prompt}`
      : input.prompt;
    const command = ["copilot", "-p", prompt, "--allow-all"];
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
        adapterKind: "copilot-cli",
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
        "copilot",
        "-p",
        buildExecutionPrompt(context),
        "--allow-tool",
        "shell",
        "--allow-tool",
        "write",
      ],
      workingDirectory: process.cwd(),
      prompt: buildExecutionPrompt(context),
      notes:
        "Use Copilot CLI print mode so Squadron can submit one-shot prompts and control the allowed tool surface explicitly.",
      estimatedCostUsd:
        Math.max(context.issue.estimateHours, 1) *
        estimateHourlyBurnUsd(context.agent.budgetMonthlyUsd),
    };
  },
};
