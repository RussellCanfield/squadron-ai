import type {
  AdapterDiscovery,
  AdapterGuide,
  AdapterKind,
  AdapterUsageEstimate,
  BoardIssue,
  CompanyGoal,
  OrgAgent,
} from "@squadron/shared";
import { estimateAdapterUsage } from "@squadron/shared";

export interface AdapterExecutionContext {
  goal: CompanyGoal;
  issue: BoardIssue;
  agent: OrgAgent;
}

export interface AdapterExecutionPreview {
  command: string[];
  workingDirectory: string;
  prompt: string;
  notes: string;
  estimatedCostUsd: number;
}

export interface AdapterPromptRequest {
  prompt: string;
  workingDirectory: string;
  model?: string;
  systemPrompt?: string;
  jsonSchema?: Record<string, unknown>;
}

export interface AdapterPromptResult extends AdapterUsageEstimate {
  command: string[];
  workingDirectory: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface AgentAdapter {
  kind: AdapterKind;
  label: string;
  description: string;
  executionMode: "cli" | "provider";
  models: string[];
  defaultModel: string;
  guide: AdapterGuide;
  discover: () => Promise<AdapterDiscovery>;
  invokePrompt: (
    input: AdapterPromptRequest,
  ) => Promise<AdapterPromptResult>;
  planExecution: (
    context: AdapterExecutionContext,
  ) => Promise<AdapterExecutionPreview>;
}

export function buildExecutionPrompt(
  context: AdapterExecutionContext,
): string {
  const managerLine = context.agent.reportsToId
    ? `Manager agent id: ${context.agent.reportsToId}`
    : "Top-level executive agent";

  return [
    `You are ${context.agent.name}, acting as ${context.agent.title} for Squadron-AI.`,
    `Goal: ${context.goal.title}`,
    `Goal context: ${context.goal.description}`,
    `Target metric: ${context.goal.targetMetric}`,
    managerLine,
    `Current issue: ${context.issue.title}`,
    `Issue summary: ${context.issue.summary}`,
    `Priority: ${context.issue.priority}`,
    `Expected deliverable: move this task toward completion and post a milestone update if you hit a decision point.`,
  ].join("\n");
}

async function readStream(stream: ReadableStream<Uint8Array> | null) {
  if (!stream) {
    return "";
  }

  return new Response(stream).text();
}

export async function runCommand(
  input: string[] | { cmd: string[]; cwd?: string },
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const options = Array.isArray(input) ? { cmd: input } : input;
  const process = Bun.spawn({
    cmd: options.cmd,
    cwd: options.cwd,
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    readStream(process.stdout),
    readStream(process.stderr),
    process.exited,
  ]);

  return {
    exitCode,
    stdout: stdout.trim(),
    stderr: stderr.trim(),
  };
}

export async function commandExists(command: string): Promise<boolean> {
  const shell = process.env.SHELL || "/bin/zsh";
  const result = await runCommand([shell, "-lc", `command -v ${command}`]);
  return result.exitCode === 0 && result.stdout.length > 0;
}

export function buildPromptUsageEstimate(input: {
  adapterKind: AdapterKind;
  model: string;
  prompt: string;
  systemPrompt?: string;
  jsonSchema?: Record<string, unknown>;
  outputText: string;
}): AdapterUsageEstimate {
  const promptText = [
    input.systemPrompt?.trim() ?? "",
    input.prompt.trim(),
    input.jsonSchema ? JSON.stringify(input.jsonSchema) : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return estimateAdapterUsage({
    adapterKind: input.adapterKind,
    model: input.model,
    promptText,
    completionText: input.outputText,
  });
}

export async function discoverCliAdapter(options: {
  kind: AdapterKind;
  label: string;
  commandLabel: string;
  executable: string;
  versionArgs?: string[];
  notes: string;
  models: string[];
  defaultModel: string;
  guide: AdapterGuide;
}): Promise<AdapterDiscovery> {
  const available = await commandExists(options.executable);

  if (!available) {
    return {
      kind: options.kind,
      label: options.label,
      available: false,
      status: "missing",
      command: options.commandLabel,
      version: null,
      notes: options.notes,
      executionMode: "cli",
      models: options.models,
      defaultModel: options.defaultModel,
      guide: options.guide,
    };
  }

  const versionResult = await runCommand([
    options.executable,
    ...(options.versionArgs ?? ["--version"]),
  ]);

  return {
    kind: options.kind,
    label: options.label,
    available: true,
    status: "ready",
    command: options.commandLabel,
    version:
      versionResult.exitCode === 0
        ? versionResult.stdout || versionResult.stderr || "installed"
        : "installed",
    notes: options.notes,
    executionMode: "cli",
    models: options.models,
    defaultModel: options.defaultModel,
    guide: options.guide,
  };
}
