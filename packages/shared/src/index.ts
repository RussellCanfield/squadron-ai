import { z } from "zod";

export const adapterKinds = [
  "claude-code",
  "codex",
  "copilot-cli",
  "langchain",
] as const;

export const goalStatuses = [
  "draft",
  "approved",
  "executing",
  "completed",
] as const;

export const lanes = [
  "backlog",
  "planned",
  "in_progress",
  "review",
  "blocked",
  "done",
] as const;

export const issuePriorities = ["critical", "high", "medium", "low"] as const;
export const issueActivityKinds = [
  "status",
  "assignment",
  "review",
  "delivery",
  "note",
] as const;
export const inboxKinds = ["decision", "milestone", "risk", "handoff"] as const;
export const inboxStatuses = ["unread", "open", "closed"] as const;
export const autonomyLevels = ["review-required", "balanced", "high"] as const;
export const agentStatuses = ["idle", "planning", "working", "blocked"] as const;
export const adapterAvailabilityStatuses = ["ready", "partial", "missing"] as const;
export const executionModes = ["cli", "provider"] as const;
export const onboardingChatRoles = ["assistant", "user"] as const;
export const governanceModes = [
  "tight-control",
  "milestone-approvals",
  "high-autonomy",
] as const;
export const adapterUsageOperations = [
  "company-draft",
  "agent-draft",
  "goal-draft",
  "issue-execution",
] as const;
export const reviewResponseActions = ["approve", "request_changes"] as const;

export type AdapterKind = (typeof adapterKinds)[number];
export type GoalStatus = (typeof goalStatuses)[number];
export type KanbanLane = (typeof lanes)[number];
export type IssuePriority = (typeof issuePriorities)[number];
export type IssueActivityKind = (typeof issueActivityKinds)[number];
export type InboxKind = (typeof inboxKinds)[number];
export type InboxStatus = (typeof inboxStatuses)[number];
export type AutonomyLevel = (typeof autonomyLevels)[number];
export type AgentStatus = (typeof agentStatuses)[number];
export type AdapterAvailabilityStatus =
  (typeof adapterAvailabilityStatuses)[number];
export type ExecutionMode = (typeof executionModes)[number];
export type OnboardingChatRole = (typeof onboardingChatRoles)[number];
export type GovernanceMode = (typeof governanceModes)[number];
export type AdapterUsageOperation = (typeof adapterUsageOperations)[number];
export type ReviewResponseAction = (typeof reviewResponseActions)[number];

export const governanceModeLabels: Record<GovernanceMode, string> = {
  "tight-control": "Tight control",
  "milestone-approvals": "Milestone approvals",
  "high-autonomy": "High autonomy",
};

export const governanceModeDescriptions: Record<GovernanceMode, string> = {
  "tight-control":
    "Agents pause more often for approval and the squad advances more conservatively.",
  "milestone-approvals":
    "Agents keep moving, but milestones, major decisions, and critical reviews surface to the user.",
  "high-autonomy":
    "Agents run with more freedom and only escalate the most meaningful decisions or blockers.",
};

export interface CompanySummary {
  id: string;
  name: string;
  tagline: string;
  governanceMode: GovernanceMode;
  monthlyBudgetUsd: number;
  createdAt: string;
}

export interface CompanyProfile extends CompanySummary {
  mission: string;
  budgetAllocatedUsd: number;
}

export interface OrgAgent {
  id: string;
  name: string;
  title: string;
  department: string;
  roleSummary: string;
  reportsToId: string | null;
  adapterKind: AdapterKind;
  budgetMonthlyUsd: number;
  autonomy: AutonomyLevel;
  status: AgentStatus;
  model: string;
  activeTasks: number;
  progress: number;
}

export interface CompanyGoal {
  id: string;
  title: string;
  description: string;
  targetMetric: string;
  status: GoalStatus;
  budgetCapUsd: number;
  spentUsd: number;
  createdAt: string;
  approvedAt: string | null;
}

export interface BoardIssue {
  id: string;
  goalId: string;
  title: string;
  summary: string;
  lane: KanbanLane;
  priority: IssuePriority;
  assigneeAgentId: string | null;
  estimateHours: number;
  spentUsd: number;
  progress: number;
  blockedByIds: string[];
  milestone: boolean;
}

export interface IssueActivityItem {
  id: string;
  goalId: string;
  issueId: string;
  agentId: string | null;
  kind: IssueActivityKind;
  title: string;
  body: string;
  createdAt: string;
}

export interface InboxItem {
  id: string;
  issueId: string | null;
  kind: InboxKind;
  status: InboxStatus;
  subject: string;
  body: string;
  fromAgentId: string | null;
  toEntity: "user" | "agent" | "team";
  createdAt: string;
}

export interface AgentTrafficSnapshot {
  id: string;
  agentId: string;
  completedTasks: number;
  activeThreads: number;
  inboxEscalations: number;
  costTodayUsd: number;
  utilization: number;
  lastUpdate: string;
}

export interface AdapterDiscovery {
  kind: AdapterKind;
  label: string;
  available: boolean;
  status: AdapterAvailabilityStatus;
  command: string;
  version: string | null;
  notes: string;
  executionMode: ExecutionMode;
  models: string[];
  defaultModel: string;
  guide: AdapterGuide;
}

export interface AdapterGuideDoc {
  label: string;
  url: string | null;
  sourceType: "official-doc" | "local-help";
  note?: string;
}

export interface AdapterCommandExample {
  label: string;
  command: string;
}

export interface AdapterGuide {
  summary: string;
  promptPassing: string;
  systemPrompting: string;
  directoryAccess: string;
  permissions: string;
  skills: string;
  configLocation: string;
  examples: AdapterCommandExample[];
  docs: AdapterGuideDoc[];
}

export interface AdapterUsageEstimate {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface AdapterUsageSnapshot extends AdapterUsageEstimate {
  id: string;
  companyId: string | null;
  agentId: string | null;
  goalId: string | null;
  issueId: string | null;
  adapterKind: AdapterKind;
  operation: AdapterUsageOperation;
  createdAt: string;
}

export interface DashboardMetrics {
  activeAgents: number;
  totalTasks: number;
  completedTasks: number;
  openInboxItems: number;
  budgetCapUsd: number;
  budgetSpentUsd: number;
  budgetAllocatedUsd: number;
  executionSpendUsd: number;
  adapterSpendUsd: number;
  trackedSpendUsd: number;
  adapterTokens: number;
}

export interface DashboardData {
  company: CompanyProfile;
  metrics: DashboardMetrics;
  goal: CompanyGoal | null;
  agents: OrgAgent[];
  issues: BoardIssue[];
  inbox: InboxItem[];
  traffic: AgentTrafficSnapshot[];
  adapters: AdapterDiscovery[];
  usage: AdapterUsageSnapshot[];
}

export type DashboardEventReason =
  | "initial"
  | "company-updated"
  | "goal-created"
  | "goal-reassigned"
  | "goal-cycle"
  | "agent-created"
  | "issue-moved"
  | "inbox-updated";

export interface DashboardUpdatedEvent {
  type: "dashboard.updated";
  companyId: string;
  reason: DashboardEventReason;
  timestamp: string;
  dashboard: DashboardData;
}

export interface DashboardHeartbeatEvent {
  type: "heartbeat";
  companyId: string;
  timestamp: string;
}

export type DashboardStreamEvent = DashboardUpdatedEvent | DashboardHeartbeatEvent;

export interface OnboardingChatMessage {
  id: string;
  role: OnboardingChatRole;
  content: string;
}

export interface FounderDraftInput {
  name: string;
  title: string;
  department: string;
  roleSummary: string;
  budgetMonthlyUsd: number;
  autonomy: AutonomyLevel;
  model: string;
}

export interface CompanyOnboardingDraft {
  adapterKind: AdapterKind;
  company: CreateCompanyInput;
  founder: FounderDraftInput;
  assistantSummary: string | null;
  warnings: string[];
}

export interface AgentRoleDraft {
  role: AgentRoleDraftInput;
  assistantSummary: string | null;
  warnings: string[];
}

export interface GoalIssueDraft {
  title: string;
  summary: string;
  lane: KanbanLane;
  priority: IssuePriority;
  assigneeAgentId: string | null;
  estimateHours: number;
  blockedByCount: number;
  milestone: boolean;
}

export interface GoalPlanDraft {
  goal: CreateGoalInput;
  assistantSummary: string | null;
  warnings: string[];
  questions: string[];
  issuePreview: GoalIssueDraft[];
}

export interface OnboardingCommitResult {
  company: CompanyProfile;
  founder: OrgAgent;
}

export const createCompanyInputSchema = z.object({
  name: z.string().min(2).max(80),
  tagline: z.string().min(2).max(160),
  mission: z.string().min(20).max(1200),
  governanceMode: z.enum(governanceModes),
  monthlyBudgetUsd: z.number().positive().max(10_000_000),
});

export type CreateCompanyInput = z.infer<typeof createCompanyInputSchema>;

export const onboardingChatMessageSchema = z.object({
  id: z.string().min(1).max(120),
  role: z.enum(onboardingChatRoles),
  content: z.string().min(1).max(4_000),
});

export type OnboardingChatMessageInput = z.infer<typeof onboardingChatMessageSchema>;

export const createGoalInputSchema = z.object({
  title: z.string().min(6).max(120),
  description: z.string().min(20).max(1200),
  targetMetric: z.string().min(5).max(120),
  budgetCapUsd: z.number().positive().max(1_000_000),
});

export type CreateGoalInput = z.infer<typeof createGoalInputSchema>;

export const createAgentInputSchema = z.object({
  name: z.string().min(2).max(80),
  title: z.string().min(2).max(80),
  department: z.string().min(2).max(80),
  roleSummary: z.string().min(10).max(400),
  reportsToId: z.string().nullable().optional(),
  adapterKind: z.enum(adapterKinds),
  budgetMonthlyUsd: z.number().positive().max(500_000),
  autonomy: z.enum(autonomyLevels),
  model: z.string().min(2).max(80),
});

export type CreateAgentInput = z.infer<typeof createAgentInputSchema>;

export const agentRoleDraftInputSchema = createAgentInputSchema.extend({
  model: z.string().max(80),
});

export type AgentRoleDraftInput = z.infer<typeof agentRoleDraftInputSchema>;

export const founderCommitInputSchema = createAgentInputSchema.omit({
  reportsToId: true,
  adapterKind: true,
});

export const founderDraftInputSchema = founderCommitInputSchema.extend({
  model: z.string().max(80),
});

export type FounderDraftInputSchema = z.infer<typeof founderDraftInputSchema>;

export const companyOnboardingDraftSchema = z.object({
  adapterKind: z.enum(adapterKinds),
  company: createCompanyInputSchema,
  founder: founderDraftInputSchema,
  assistantSummary: z.string().min(1).max(500).nullable(),
  warnings: z.array(z.string().min(1).max(240)).default([]),
});

export const createCompanyDraftInputSchema = z.object({
  adapterKind: z.enum(adapterKinds),
  transcript: z.array(onboardingChatMessageSchema).min(1).max(40),
});

export type CreateCompanyDraftInput = z.infer<typeof createCompanyDraftInputSchema>;

export const createAgentDraftInputSchema = z.object({
  adapterKind: z.enum(adapterKinds),
  prompt: z.string().min(2).max(2_000),
});

export type CreateAgentDraftInput = z.infer<typeof createAgentDraftInputSchema>;

export const agentRoleDraftSchema = z.object({
  role: agentRoleDraftInputSchema,
  assistantSummary: z.string().min(1).max(500).nullable(),
  warnings: z.array(z.string().min(1).max(240)).default([]),
});

export const createGoalDraftInputSchema = z.object({
  adapterKind: z.enum(adapterKinds),
  prompt: z.string().min(2).max(2_000),
});

export type CreateGoalDraftInput = z.infer<typeof createGoalDraftInputSchema>;

export const updateIssuePlacementInputSchema = z.object({
  lane: z.enum(lanes),
  position: z.number().int().min(0).max(200),
});

export type UpdateIssuePlacementInput = z.infer<typeof updateIssuePlacementInputSchema>;

export const respondToInboxReviewInputSchema = z
  .object({
    action: z.enum(reviewResponseActions),
    feedback: z.string().trim().max(1_200).default(""),
  })
  .superRefine((value, context) => {
    if (value.action === "request_changes" && value.feedback.trim().length < 4) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Feedback is required when requesting changes.",
        path: ["feedback"],
      });
    }
  });

export type RespondToInboxReviewInput = z.infer<typeof respondToInboxReviewInputSchema>;

export const goalIssueDraftSchema = z.object({
  title: z.string().min(2).max(120),
  summary: z.string().min(10).max(600),
  lane: z.enum(lanes),
  priority: z.enum(issuePriorities),
  assigneeAgentId: z.string().nullable(),
  estimateHours: z.number().positive().max(250),
  blockedByCount: z.number().int().min(0).max(20),
  milestone: z.boolean(),
});

export const goalPlanDraftSchema = z.object({
  goal: createGoalInputSchema,
  assistantSummary: z.string().min(1).max(500).nullable(),
  warnings: z.array(z.string().min(1).max(240)).default([]),
  questions: z.array(z.string().min(1).max(240)).max(5).default([]),
  issuePreview: z.array(goalIssueDraftSchema).max(20),
});

export const commitCompanyOnboardingInputSchema = z.object({
  adapterKind: z.enum(adapterKinds),
  company: createCompanyInputSchema,
  founder: founderCommitInputSchema,
});

export type CommitCompanyOnboardingInput = z.infer<
  typeof commitCompanyOnboardingInputSchema
>;

export function estimateHourlyBurnUsd(monthlyBudgetUsd: number) {
  const normalizedBudget = Number.isFinite(monthlyBudgetUsd)
    ? Math.max(monthlyBudgetUsd, 0)
    : 0;

  return Math.round(Math.max(12, Math.min(normalizedBudget / 160, 5_000)) * 100) / 100;
}

export interface ModelTokenPricing {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
}

const codexPricing: ModelTokenPricing = {
  inputUsdPerMillionTokens: 1.25,
  outputUsdPerMillionTokens: 10,
};

const codexMiniPricing: ModelTokenPricing = {
  inputUsdPerMillionTokens: 0.4,
  outputUsdPerMillionTokens: 1.6,
};

const claudeSonnetPricing: ModelTokenPricing = {
  inputUsdPerMillionTokens: 3,
  outputUsdPerMillionTokens: 15,
};

const claudeOpusPricing: ModelTokenPricing = {
  inputUsdPerMillionTokens: 15,
  outputUsdPerMillionTokens: 75,
};

const adapterFallbackPricing: Record<AdapterKind, ModelTokenPricing> = {
  "claude-code": claudeSonnetPricing,
  codex: codexPricing,
  "copilot-cli": codexPricing,
  langchain: {
    inputUsdPerMillionTokens: 2.5,
    outputUsdPerMillionTokens: 10,
  },
};

const exactModelPricing: Record<string, ModelTokenPricing> = {
  "claude-opus-4.6": claudeOpusPricing,
  "claude-sonnet-4.6": claudeSonnetPricing,
  "gpt-5-codex": codexPricing,
  "gpt-5.1-codex": codexPricing,
  "gpt-5.1-codex-mini": codexMiniPricing,
  "gpt-5.2-codex": codexPricing,
  "gpt-5.3-codex": codexPricing,
  "gpt-5.4": codexPricing,
};

export function estimateTextTokens(text: string) {
  const normalized = text.trim();
  if (!normalized) {
    return 0;
  }

  return Math.max(1, Math.ceil(normalized.length / 4));
}

export function resolveModelTokenPricing(
  adapterKind: AdapterKind,
  model: string,
): ModelTokenPricing {
  const normalizedModel = model.trim().toLowerCase();
  const exactMatch = exactModelPricing[normalizedModel];

  if (exactMatch) {
    return exactMatch;
  }

  if (normalizedModel.includes("claude-opus")) {
    return claudeOpusPricing;
  }

  if (normalizedModel.includes("claude-sonnet")) {
    return claudeSonnetPricing;
  }

  if (normalizedModel.includes("mini")) {
    return codexMiniPricing;
  }

  if (normalizedModel.includes("codex") || normalizedModel.startsWith("gpt-5")) {
    return codexPricing;
  }

  return adapterFallbackPricing[adapterKind];
}

export function estimateAdapterUsage(input: {
  adapterKind: AdapterKind;
  model: string;
  promptText: string;
  completionText: string;
}): AdapterUsageEstimate {
  const promptTokens = estimateTextTokens(input.promptText);
  const completionTokens = estimateTextTokens(input.completionText);
  const pricing = resolveModelTokenPricing(input.adapterKind, input.model);
  const estimatedCostUsd =
    (promptTokens / 1_000_000) * pricing.inputUsdPerMillionTokens +
    (completionTokens / 1_000_000) * pricing.outputUsdPerMillionTokens;

  return {
    model: input.model,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimatedCostUsd: Math.round(estimatedCostUsd * 100000) / 100000,
  };
}

export function normalizeGovernanceMode(value: unknown): GovernanceMode {
  if (typeof value !== "string") {
    return "milestone-approvals";
  }

  const trimmed = value.trim();
  if ((governanceModes as readonly string[]).includes(trimmed)) {
    return trimmed as GovernanceMode;
  }

  const normalized = trimmed.toLowerCase();

  if (
    normalized.includes("tight") ||
    normalized.includes("review required") ||
    normalized.includes("review-required") ||
    normalized.includes("strict")
  ) {
    return "tight-control";
  }

  if (
    normalized.includes("high autonomy") ||
    normalized.includes("high-autonomy") ||
    normalized.includes("autonomous")
  ) {
    return "high-autonomy";
  }

  if (
    normalized.includes("milestone") ||
    normalized.includes("lightweight approval") ||
    normalized.includes("founder-led")
  ) {
    return "milestone-approvals";
  }

  return "milestone-approvals";
}
