import type { AdapterKind } from "@squadron/shared";
import { claudeCodeAdapter } from "@squadron/adapter-claude-code";
import { codexAdapter } from "@squadron/adapter-codex";
import { copilotCliAdapter } from "@squadron/adapter-copilot-cli";
import { langchainAdapter } from "@squadron/adapter-langchain";

export const adapters = [
  claudeCodeAdapter,
  codexAdapter,
  copilotCliAdapter,
  langchainAdapter,
];

export async function discoverAllAdapters() {
  return Promise.all(adapters.map((adapter) => adapter.discover()));
}

export function getAdapterByKind(kind: AdapterKind) {
  return adapters.find((adapter) => adapter.kind === kind) ?? null;
}
