import {
  buildPromptUsageEstimate,
  buildExecutionPrompt,
  commandExists,
  runCommand,
  type AgentAdapter,
} from "@squadron/agent-runtime";
import { estimateHourlyBurnUsd, type AdapterGuide } from "@squadron/shared";

const langchainModels: string[] = [];
const langchainDefaultModel = "";

function detectProviderConfiguration() {
  return {
    openRouter: Boolean(process.env.OPENROUTER_API_KEY),
    ollamaHost: Boolean(process.env.OLLAMA_HOST),
    lmStudioBaseUrl: Boolean(process.env.LMSTUDIO_BASE_URL),
  };
}

const langchainGuide: AdapterGuide = {
  summary:
    "LangChain DeepAgents provides the orchestration layer for provider-backed execution, while OpenRouter, Ollama, and LM Studio supply the actual models or local endpoints.",
  promptPassing:
    "Use `deepagents -n '<prompt>'` for non-interactive runs. Provider-backed prompt handoff can also target LM Studio with `lms chat -p` or Ollama with `ollama run MODEL '<prompt>'`.",
  systemPrompting:
    "DeepAgents backend config selects the model and backend. LM Studio exposes `-s/--system-prompt`, while Ollama system behavior is typically embedded in the chat or API payload.",
  directoryAccess:
    "DeepAgents can trust the current project MCP setup with `--trust-project-mcp`. CLI-based provider fallbacks should run from the target repository root.",
  permissions:
    "Use `--shell-allow-list` plus `--auto-approve` in DeepAgents for approved automation. Ollama exposes `--experimental-yolo` to skip tool approvals, and LM Studio exposes `-y` for CLI confirmations.",
  skills:
    "DeepAgents supports project skills in `.deepagents/skills` and user skills in `~/.deepagents/skills`. Provider-specific behavior is configured through backend settings and environment variables.",
  configLocation:
    "DeepAgents skills live in `.deepagents/skills` and `~/.deepagents/skills`. Backends use env vars such as `OPENROUTER_API_KEY`, `OLLAMA_HOST`, and `LMSTUDIO_BASE_URL` plus optional `--backend-config` JSON.",
  examples: [
    {
      label: "DeepAgents with OpenRouter",
      command:
        "deepagents -n '<prompt>' --auto-approve --shell-allow-list recommended --trust-project-mcp --backend-config '{\"model\":\"openrouter:openai/gpt-5.1\"}'",
    },
    {
      label: "LM Studio direct CLI",
      command:
        "lms chat <model> -p '<prompt>' -s '<system>' -y",
    },
    {
      label: "Ollama direct CLI",
      command:
        "ollama run <model> '<prompt>' --format json --experimental-yolo",
    },
  ],
  docs: [
    {
      label: "DeepAgents CLI overview",
      url: "https://docs.langchain.com/oss/python/deepagents/cli/overview",
      sourceType: "official-doc",
    },
    {
      label: "DeepAgents skills",
      url: "https://docs.langchain.com/oss/python/deepagents/skills",
      sourceType: "official-doc",
    },
    {
      label: "DeepAgents backends",
      url: "https://docs.langchain.com/oss/python/deepagents/backends",
      sourceType: "official-doc",
    },
    {
      label: "LM Studio CLI",
      url: "https://lmstudio.ai/docs/cli",
      sourceType: "official-doc",
    },
    {
      label: "LM Studio OpenAI-compatible API",
      url: "https://lmstudio.ai/docs/developer/openai-compat",
      sourceType: "official-doc",
    },
    {
      label: "Ollama API and tool calling",
      url: "https://docs.ollama.com/api",
      sourceType: "official-doc",
    },
    {
      label: "OpenRouter quickstart",
      url: "https://openrouter.ai/docs/quickstart",
      sourceType: "official-doc",
    },
    {
      label: "Local provider help review",
      url: null,
      sourceType: "local-help",
      note: "Validated `lms chat` and `ollama run` prompt, system prompt, JSON output, and auto-approval flags against installed binaries. `deepagents` was not installed locally during the review.",
    },
  ],
};

export const langchainAdapter: AgentAdapter = {
  kind: "langchain",
  label: "LangChain DeepAgents",
  description:
    "Provider-backed orchestration for OpenRouter, Ollama, and LM Studio.",
  executionMode: "provider",
  models: langchainModels,
  defaultModel: langchainDefaultModel,
  guide: langchainGuide,
  async discover() {
    const providerConfig = detectProviderConfiguration();
    const hasDeepAgentsBinary = await commandExists("deepagents");
    const hasOllamaBinary = await commandExists("ollama");
    const hasLmStudioBinary = await commandExists("lms");
    const configuredProviders = Object.entries(providerConfig)
      .filter(([, configured]) => configured)
      .map(([provider]) => provider);

    const hasAnyBackendSignal =
      configuredProviders.length > 0 || hasOllamaBinary || hasLmStudioBinary;
    const available = hasDeepAgentsBinary || hasAnyBackendSignal;
    const status = hasDeepAgentsBinary
      ? "ready"
      : hasAnyBackendSignal
        ? "partial"
        : "missing";
    const detectedSignals = [
      hasDeepAgentsBinary ? "deepagents" : null,
      hasOllamaBinary ? "ollama" : null,
      hasLmStudioBinary ? "lms" : null,
      ...configuredProviders,
    ].filter(Boolean);

    return {
      kind: "langchain",
      label: "LangChain DeepAgents",
      available,
      status,
      command: "deepagents",
      version: detectedSignals.length > 0 ? detectedSignals.join(", ") : null,
      notes: available
        ? hasDeepAgentsBinary
          ? "DeepAgents or backend signals were detected. Squadron can target documented DeepAgents, LM Studio, Ollama, and OpenRouter execution paths."
          : "Provider backends were detected, but the `deepagents` CLI is not installed locally. Squadron can still track the required backend wiring and direct-provider fallbacks."
        : "No DeepAgents installation or provider configuration detected yet. Install `deepagents` or configure OpenRouter, Ollama, or LM Studio to activate this adapter.",
      executionMode: "provider",
      models: langchainModels,
      defaultModel: langchainDefaultModel,
      guide: langchainGuide,
    };
  },
  async invokePrompt(input) {
    const model = input.model?.trim() || langchainDefaultModel || "provider-default";
    const prompt = input.systemPrompt
      ? `${input.systemPrompt}\n\n${input.prompt}`
      : input.prompt;
    const command = [
      "deepagents",
      "-n",
      prompt,
      "--auto-approve",
      "--shell-allow-list",
      "recommended",
      "--trust-project-mcp",
    ];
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
        adapterKind: "langchain",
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
        "deepagents",
        "-n",
        buildExecutionPrompt(context),
        "--auto-approve",
        "--shell-allow-list",
        "recommended",
        "--trust-project-mcp",
      ],
      workingDirectory: process.cwd(),
      prompt: buildExecutionPrompt(context),
      notes:
        "Provider-backed execution preview using the documented DeepAgents CLI form, with direct LM Studio and Ollama fallbacks captured in the adapter guide.",
      estimatedCostUsd:
        Math.max(context.issue.estimateHours, 1) *
        estimateHourlyBurnUsd(context.agent.budgetMonthlyUsd),
    };
  },
};
