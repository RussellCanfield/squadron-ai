import { Database } from "bun:sqlite";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import type {
  AdapterUsageEstimate,
  AdapterUsageOperation,
  AdapterUsageSnapshot,
  AgentTrafficSnapshot,
  BoardIssue,
  CommitCompanyOnboardingInput,
  CompanyGoal,
  CompanyProfile,
  CompanySummary,
  CreateAgentInput,
  CreateCompanyInput,
  CreateGoalInput,
  DashboardData,
  DashboardMetrics,
  InboxItem,
  IssueActivityItem,
  OnboardingCommitResult,
  OrgAgent,
  UpdateIssuePlacementInput,
} from "@squadron/shared";
import {
  estimateHourlyBurnUsd,
  governanceModeLabels,
  lanes,
  normalizeGovernanceMode,
  type GovernanceMode,
} from "@squadron/shared";
import { discoverAllAdapters, getAdapterByKind } from "./adapters";
import { generateGoalIssues } from "./planner";

type CompanyRow = {
  id: string;
  name: string;
  tagline: string;
  mission: string;
  governance_mode: string;
  monthly_budget_usd: number;
  created_at: string;
};

type AgentRow = {
  id: string;
  company_id: string;
  name: string;
  title: string;
  department: string;
  role_summary: string;
  reports_to_id: string | null;
  adapter_kind: OrgAgent["adapterKind"];
  budget_monthly_usd: number;
  hourly_burn_usd: number;
  autonomy: OrgAgent["autonomy"];
  model: string;
  machine_target: string;
  created_at: string;
};

type GoalRow = {
  id: string;
  company_id: string;
  title: string;
  description: string;
  target_metric: string;
  status: CompanyGoal["status"];
  budget_cap_usd: number;
  spent_usd: number;
  created_at: string;
  approved_at: string | null;
};

type IssueRow = {
  id: string;
  company_id: string;
  goal_id: string;
  title: string;
  summary: string;
  lane: BoardIssue["lane"];
  priority: BoardIssue["priority"];
  assignee_agent_id: string | null;
  estimate_hours: number;
  spent_usd: number;
  progress: number;
  blocked_by_ids: string;
  milestone: number;
  sort_order: number;
  updated_at: string;
};

type InboxRow = {
  id: string;
  company_id: string;
  goal_id: string;
  issue_id: string | null;
  kind: InboxItem["kind"];
  status: InboxItem["status"];
  subject: string;
  body: string;
  from_agent_id: string | null;
  to_entity: InboxItem["toEntity"];
  created_at: string;
};

type IssueActivityRow = {
  id: string;
  company_id: string;
  goal_id: string;
  issue_id: string;
  agent_id: string | null;
  kind: IssueActivityItem["kind"];
  title: string;
  body: string;
  created_at: string;
};

type AdapterUsageRow = {
  id: string;
  company_id: string | null;
  agent_id: string | null;
  goal_id: string | null;
  issue_id: string | null;
  adapter_kind: AdapterUsageSnapshot["adapterKind"];
  operation: AdapterUsageSnapshot["operation"];
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  created_at: string;
};

type TableInfoRow = {
  name: string;
};

const dataDirectory = resolve(import.meta.dir, "../../../data");
const databasePath = resolve(dataDirectory, "squadron.sqlite");
const workspaceRoot = resolve(import.meta.dir, "../../..");
const issueExecutionStatuses = ["blocked", "in_progress", "review", "done"] as const;
const executionInboxKinds = ["decision", "risk"] as const;

type IssueExecutionStatus = (typeof issueExecutionStatuses)[number];

type IssueExecutionResult = {
  blockingReason: string;
  deliverable: string;
  nextStep: string;
  progress: number;
  status: IssueExecutionStatus;
  summary: string;
  usage: AdapterUsageEstimate;
  userMessage: {
    body: string;
    kind: InboxItem["kind"];
    subject: string;
  } | null;
};

const issueExecutionOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "status",
    "progress",
    "deliverable",
    "nextStep",
    "blockingReason",
    "userMessageKind",
    "userMessageSubject",
    "userMessageBody",
  ],
  properties: {
    summary: { type: "string" },
    status: { type: "string", enum: [...issueExecutionStatuses] },
    progress: { type: "number" },
    deliverable: { type: "string" },
    nextStep: { type: "string" },
    blockingReason: { type: "string" },
    userMessageKind: { type: "string", enum: ["", ...executionInboxKinds] },
    userMessageSubject: { type: "string" },
    userMessageBody: { type: "string" },
  },
} as const satisfies Record<string, unknown>;

mkdirSync(dataDirectory, { recursive: true });

const database = new Database(databasePath, { create: true });

database.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS company_profile (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    mission TEXT NOT NULL,
    governance_mode TEXT NOT NULL,
    monthly_budget_usd REAL NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    company_id TEXT,
    name TEXT NOT NULL,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    role_summary TEXT NOT NULL,
    reports_to_id TEXT,
    adapter_kind TEXT NOT NULL,
    budget_monthly_usd REAL NOT NULL,
    hourly_burn_usd REAL NOT NULL,
    autonomy TEXT NOT NULL,
    model TEXT NOT NULL,
    machine_target TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    company_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    target_metric TEXT NOT NULL,
    status TEXT NOT NULL,
    budget_cap_usd REAL NOT NULL,
    spent_usd REAL NOT NULL,
    created_at TEXT NOT NULL,
    approved_at TEXT
  );

  CREATE TABLE IF NOT EXISTS issues (
    id TEXT PRIMARY KEY,
    company_id TEXT,
    goal_id TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    lane TEXT NOT NULL,
    priority TEXT NOT NULL,
    assignee_agent_id TEXT,
    estimate_hours REAL NOT NULL,
    spent_usd REAL NOT NULL,
    progress INTEGER NOT NULL,
    blocked_by_ids TEXT NOT NULL,
    milestone INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS inbox_messages (
    id TEXT PRIMARY KEY,
    company_id TEXT,
    goal_id TEXT NOT NULL,
    issue_id TEXT,
    kind TEXT NOT NULL,
    status TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    from_agent_id TEXT,
    to_entity TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS issue_activity (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    goal_id TEXT NOT NULL,
    issue_id TEXT NOT NULL,
    agent_id TEXT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS adapter_usage (
    id TEXT PRIMARY KEY,
    company_id TEXT,
    agent_id TEXT,
    goal_id TEXT,
    issue_id TEXT,
    adapter_kind TEXT NOT NULL,
    operation TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_tokens INTEGER NOT NULL,
    completion_tokens INTEGER NOT NULL,
    total_tokens INTEGER NOT NULL,
    estimated_cost_usd REAL NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function nowIso() {
  return new Date().toISOString();
}

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

type StoredAgentRecord = Omit<OrgAgent, "activeTasks" | "progress" | "status"> & {
  hourlyBurnUsd: number;
  machineTarget: string;
};

function deriveAgentMachineTarget(adapterKind: OrgAgent["adapterKind"]) {
  return {
    "claude-code": "Local Claude Code workspace",
    codex: "Local Codex workspace",
    "copilot-cli": "GitHub Copilot CLI workspace",
    langchain: "LangChain DeepAgents runtime",
  }[adapterKind];
}

function priorityWeight(priority: BoardIssue["priority"]) {
  return {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  }[priority];
}

function serializeIds(ids: string[]) {
  return JSON.stringify(ids);
}

function parseIds(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter(Boolean).map(String) : [];
  } catch {
    return [];
  }
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.slice(0, maxLength).trim() : value;
}

function stripAnsi(value: string) {
  return value.replace(/\u001B\[[0-9;]*m/g, "");
}

function normalizeIssueActivityTitle(title: string) {
  if (/\b(?:codex|claude(?: code)?|copilot cli|langchain deepagents)\s+output$/i.test(title)) {
    return "Agent update";
  }

  return title;
}

function extractFirstJsonObject(text: string) {
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        continue;
      }

      if (char === "\"") {
        inString = false;
      }

      continue;
    }

    if (char === "\"") {
      inString = true;
      continue;
    }

    if (char === "{") {
      if (depth === 0) {
        start = index;
      }

      depth += 1;
      continue;
    }

    if (char === "}") {
      depth -= 1;

      if (depth === 0 && start >= 0) {
        return text.slice(start, index + 1);
      }
    }
  }

  return null;
}

function parseJsonLoose(text: string): unknown | null {
  const trimmed = stripAnsi(text).trim();

  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      try {
        return JSON.parse(fencedMatch[1].trim()) as unknown;
      } catch {
        return null;
      }
    }

    const extracted = extractFirstJsonObject(trimmed);
    if (!extracted) {
      return null;
    }

    try {
      return JSON.parse(extracted) as unknown;
    } catch {
      return null;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function normalizeExecutionText(value: unknown, fallback: string, maxLength: number) {
  const candidate = typeof value === "string" ? truncate(value.trim(), maxLength) : "";
  return candidate.length > 0 ? candidate : truncate(fallback, maxLength);
}

function findExecutionPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    const parsed = parseJsonLoose(value);
    return parsed ? findExecutionPayload(parsed) : null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const candidate = findExecutionPayload(item);
      if (candidate) {
        return candidate;
      }
    }

    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  if ("summary" in value && "status" in value && "progress" in value) {
    return value;
  }

  for (const key of ["result", "output", "content", "message", "response", "text"]) {
    const candidate = findExecutionPayload(value[key]);
    if (candidate) {
      return candidate;
    }
  }

  for (const nested of Object.values(value)) {
    const candidate = findExecutionPayload(nested);
    if (candidate) {
      return candidate;
    }
  }

  return null;
}

function normalizeIssueExecutionResult(
  issue: BoardIssue,
  payload: Record<string, unknown>,
  usage: AdapterUsageEstimate,
): IssueExecutionResult {
  const statusCandidate = typeof payload.status === "string" ? payload.status.trim() : "";
  const normalizedStatus = issueExecutionStatuses.includes(statusCandidate as IssueExecutionStatus)
    ? (statusCandidate as IssueExecutionStatus)
    : issue.lane === "review"
      ? "review"
      : "in_progress";
  const progressCandidate = parseNumber(payload.progress);
  const normalizedProgress = normalizedStatus === "done"
    ? 100
    : Math.max(
        issue.progress,
        Math.min(99, Math.round(progressCandidate ?? issue.progress + 25)),
      );
  const userMessageKind = typeof payload.userMessageKind === "string"
    ? payload.userMessageKind.trim()
    : "";
  const userMessageSubject = typeof payload.userMessageSubject === "string"
    ? truncate(payload.userMessageSubject.trim(), 120)
    : "";
  const userMessageBody = typeof payload.userMessageBody === "string"
    ? truncate(payload.userMessageBody.trim(), 600)
    : "";
  const hasUserMessage =
    executionInboxKinds.includes(userMessageKind as (typeof executionInboxKinds)[number]) &&
    userMessageSubject.length >= 5 &&
    userMessageBody.length >= 10;

  return {
    blockingReason: normalizeExecutionText(payload.blockingReason, "", 500),
    deliverable: normalizeExecutionText(payload.deliverable, "", 1_500),
    nextStep: normalizeExecutionText(payload.nextStep, "", 500),
    progress: normalizedProgress,
    status: normalizedStatus,
    summary: normalizeExecutionText(
      payload.summary,
      `Worked on ${issue.title.toLowerCase()} and moved it forward.`,
      800,
    ),
    usage,
    userMessage: hasUserMessage
      ? {
          body: userMessageBody,
          kind: userMessageKind as InboxItem["kind"],
          subject: userMessageSubject,
        }
      : null,
  };
}

function buildIssueExecutionSystemPrompt() {
  return [
    "You are Squadron AI's execution agent.",
    "You are taking a single execution pass on one workstream.",
    "Produce a concrete work update based on the provided company, goal, role, and issue context.",
    "Keep every narrative field business-facing, concise, and free of tool, provider, adapter, or model references.",
    "If you can complete the workstream from the provided context, set status to done and progress to 100.",
    "If you can make real progress but not fully finish, set status to in_progress or review with an updated progress value.",
    "If the workstream cannot continue without a missing input or decision, set status to blocked and explain why.",
    "Only fill the userMessage fields when the user truly needs to weigh in. Otherwise leave them empty.",
    "Return strict JSON only. Do not include markdown, prose, or code fences.",
  ].join("\n");
}

function buildIssueExecutionPrompt(input: {
  company: CompanyProfile;
  goal: CompanyGoal;
  issue: BoardIssue;
  agent: OrgAgent;
  dependencies: BoardIssue[];
  recentActivity: IssueActivityItem[];
}) {
  const dependencySection =
    input.dependencies.length > 0
      ? input.dependencies
          .map(
            (dependency) =>
              `- ${dependency.title} | lane=${dependency.lane} | progress=${dependency.progress}%`,
          )
          .join("\n")
      : "None";
  const recentActivitySection =
    input.recentActivity.length > 0
      ? input.recentActivity
          .map(
            (item) =>
              `- ${item.createdAt} | ${item.title}: ${truncate(item.body, 240)}`,
          )
          .join("\n")
      : "No prior execution notes.";

  return [
    "Execute one concrete pass on this workstream.",
    `Company: ${input.company.name}`,
    `Tagline: ${input.company.tagline}`,
    `Mission: ${input.company.mission}`,
    `Governance: ${governanceModeLabels[input.company.governanceMode]}`,
    `Goal: ${input.goal.title}`,
    `Goal context: ${input.goal.description}`,
    `Target metric: ${input.goal.targetMetric}`,
    `Role: ${input.agent.title} (${input.agent.name})`,
    `Department: ${input.agent.department}`,
    `Role summary: ${input.agent.roleSummary}`,
    `Current workstream: ${input.issue.title}`,
    `Work brief: ${input.issue.summary}`,
    `Current lane: ${input.issue.lane}`,
    `Current progress: ${input.issue.progress}%`,
    `Priority: ${input.issue.priority}`,
    `Estimate: ${input.issue.estimateHours} hours`,
    `Dependencies:\n${dependencySection}`,
    `Recent issue activity:\n${recentActivitySection}`,
    "Respond with the actual work output for this pass, not a meta description of how you would work.",
  ].join("\n\n");
}

function buildExecutionActivityBody(result: IssueExecutionResult) {
  const sections = [result.summary];

  if (result.deliverable) {
    sections.push(`Deliverable\n${result.deliverable}`);
  }

  if (result.nextStep) {
    sections.push(`Next step\n${result.nextStep}`);
  }

  if (result.blockingReason) {
    sections.push(`Blocker\n${result.blockingReason}`);
  }

  return sections.join("\n\n");
}

function buildExecutionFailureBody(input: {
  adapterLabel: string;
  stderr: string;
  stdout: string;
}) {
  const stderr = truncate(stripAnsi(input.stderr).trim(), 1_200);
  const stdout = truncate(stripAnsi(input.stdout).trim(), 1_200);

  return [
    `${input.adapterLabel} did not return a usable execution update for this workstream.`,
    stderr ? `stderr\n${stderr}` : null,
    stdout ? `stdout\n${stdout}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function hasColumn(tableName: string, columnName: string) {
  const columns = database
    .query(`PRAGMA table_info(${tableName})`)
    .all() as TableInfoRow[];

  return columns.some((column) => column.name === columnName);
}

function ensureColumn(tableName: string, columnName: string, definition: string) {
  if (!hasColumn(tableName, columnName)) {
    database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

function migrateLegacyCompanyScope() {
  ensureColumn("agents", "company_id", "TEXT");
  ensureColumn("goals", "company_id", "TEXT");
  ensureColumn("issues", "company_id", "TEXT");
  ensureColumn("inbox_messages", "company_id", "TEXT");
  ensureColumn("inbox_messages", "issue_id", "TEXT");

  const firstCompany = database
    .query(
      `SELECT id
       FROM company_profile
       ORDER BY datetime(created_at) ASC
       LIMIT 1`,
    )
    .get() as Pick<CompanyRow, "id"> | null;

  if (!firstCompany) {
    return;
  }

  database
    .query(
      `UPDATE agents
       SET company_id = ?1
       WHERE company_id IS NULL OR company_id = ''`,
    )
    .run(firstCompany.id);

  database
    .query(
      `UPDATE goals
       SET company_id = ?1
       WHERE company_id IS NULL OR company_id = ''`,
    )
    .run(firstCompany.id);

  database
    .query(
      `UPDATE issues
       SET company_id = COALESCE(
         (SELECT goals.company_id FROM goals WHERE goals.id = issues.goal_id),
         ?1
       )
       WHERE company_id IS NULL OR company_id = ''`,
    )
    .run(firstCompany.id);

  database
    .query(
      `UPDATE inbox_messages
       SET company_id = COALESCE(
         (SELECT goals.company_id FROM goals WHERE goals.id = inbox_messages.goal_id),
         ?1
       )
       WHERE company_id IS NULL OR company_id = ''`,
    )
    .run(firstCompany.id);
}

migrateLegacyCompanyScope();

database.exec(`
  CREATE INDEX IF NOT EXISTS idx_agents_company_id ON agents(company_id);
  CREATE INDEX IF NOT EXISTS idx_goals_company_id ON goals(company_id);
  CREATE INDEX IF NOT EXISTS idx_issues_company_goal_id ON issues(company_id, goal_id);
  CREATE INDEX IF NOT EXISTS idx_inbox_company_goal_id ON inbox_messages(company_id, goal_id);
  CREATE INDEX IF NOT EXISTS idx_issue_activity_company_issue_id ON issue_activity(company_id, issue_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_adapter_usage_company_id ON adapter_usage(company_id, created_at);
`);

function rowToCompanySummary(row: CompanyRow): CompanySummary {
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    governanceMode: normalizeGovernanceMode(row.governance_mode),
    monthlyBudgetUsd: row.monthly_budget_usd,
    createdAt: row.created_at,
  };
}

function rowToCompany(row: CompanyRow): CompanyProfile {
  return {
    ...rowToCompanySummary(row),
    mission: row.mission,
    budgetAllocatedUsd: 0,
  };
}

function rowToGoal(row: GoalRow): CompanyGoal {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    targetMetric: row.target_metric,
    status: row.status,
    budgetCapUsd: row.budget_cap_usd,
    spentUsd: row.spent_usd,
    createdAt: row.created_at,
    approvedAt: row.approved_at,
  };
}

function rowToIssue(row: IssueRow): BoardIssue & { sortOrder: number; updatedAt: string } {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    summary: row.summary,
    lane: row.lane,
    priority: row.priority,
    assigneeAgentId: row.assignee_agent_id,
    estimateHours: row.estimate_hours,
    spentUsd: row.spent_usd,
    progress: row.progress,
    blockedByIds: parseIds(row.blocked_by_ids),
    milestone: Boolean(row.milestone),
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
  };
}

function rowToInbox(row: InboxRow): InboxItem {
  return {
    id: row.id,
    issueId: row.issue_id,
    kind: row.kind,
    status: row.status,
    subject: row.subject,
    body: row.body,
    fromAgentId: row.from_agent_id,
    toEntity: row.to_entity,
    createdAt: row.created_at,
  };
}

function rowToIssueActivity(row: IssueActivityRow): IssueActivityItem {
  return {
    id: row.id,
    goalId: row.goal_id,
    issueId: row.issue_id,
    agentId: row.agent_id,
    kind: row.kind,
    title: normalizeIssueActivityTitle(row.title),
    body: row.body,
    createdAt: row.created_at,
  };
}

function rowToAdapterUsage(row: AdapterUsageRow): AdapterUsageSnapshot {
  return {
    id: row.id,
    companyId: row.company_id,
    agentId: row.agent_id,
    goalId: row.goal_id,
    issueId: row.issue_id,
    adapterKind: row.adapter_kind,
    operation: row.operation,
    model: row.model,
    promptTokens: row.prompt_tokens,
    completionTokens: row.completion_tokens,
    totalTokens: row.total_tokens,
    estimatedCostUsd: row.estimated_cost_usd,
    createdAt: row.created_at,
  };
}

function listCompanyRows() {
  return database
    .query(
      `SELECT id, name, tagline, mission, governance_mode, monthly_budget_usd, created_at
       FROM company_profile
       ORDER BY datetime(created_at) ASC, name ASC`,
    )
    .all() as CompanyRow[];
}

function getCompanyRow(companyId: string) {
  return database
    .query(
      `SELECT id, name, tagline, mission, governance_mode, monthly_budget_usd, created_at
       FROM company_profile
       WHERE id = ?1`,
    )
    .get(companyId) as CompanyRow | null;
}

function listAgentRows(companyId: string) {
  return database
    .query(
      `SELECT id, company_id, name, title, department, role_summary, reports_to_id, adapter_kind, budget_monthly_usd, hourly_burn_usd, autonomy, model, machine_target, created_at
       FROM agents
       WHERE company_id = ?1
       ORDER BY datetime(created_at) ASC`,
    )
    .all(companyId) as AgentRow[];
}

function getGoalRow(companyId: string, goalId: string) {
  return database
    .query(
      `SELECT id, company_id, title, description, target_metric, status, budget_cap_usd, spent_usd, created_at, approved_at
       FROM goals
       WHERE company_id = ?1 AND id = ?2`,
    )
    .get(companyId, goalId) as GoalRow | null;
}

function getCurrentGoalRow(companyId: string) {
  return database
    .query(
      `SELECT id, company_id, title, description, target_metric, status, budget_cap_usd, spent_usd, created_at, approved_at
       FROM goals
       WHERE company_id = ?1
       ORDER BY datetime(created_at) DESC
       LIMIT 1`,
    )
    .get(companyId) as GoalRow | null;
}

function listIssueRows(companyId: string, goalId: string) {
  return database
    .query(
      `SELECT id, company_id, goal_id, title, summary, lane, priority, assignee_agent_id, estimate_hours, spent_usd, progress, blocked_by_ids, milestone, sort_order, updated_at
       FROM issues
       WHERE company_id = ?1 AND goal_id = ?2
       ORDER BY sort_order ASC`,
    )
    .all(companyId, goalId) as IssueRow[];
}

function getIssueRow(companyId: string, issueId: string) {
  return database
    .query(
      `SELECT id, company_id, goal_id, title, summary, lane, priority, assignee_agent_id, estimate_hours, spent_usd, progress, blocked_by_ids, milestone, sort_order, updated_at
       FROM issues
       WHERE company_id = ?1 AND id = ?2`,
    )
    .get(companyId, issueId) as IssueRow | null;
}

function listInboxRows(companyId: string, goalId: string) {
  return database
    .query(
      `SELECT id, company_id, goal_id, issue_id, kind, status, subject, body, from_agent_id, to_entity, created_at
       FROM inbox_messages
       WHERE company_id = ?1 AND goal_id = ?2
       ORDER BY datetime(created_at) DESC
       LIMIT 12`,
    )
    .all(companyId, goalId) as InboxRow[];
}

function getInboxRow(companyId: string, inboxId: string) {
  return database
    .query(
      `SELECT id, company_id, goal_id, issue_id, kind, status, subject, body, from_agent_id, to_entity, created_at
       FROM inbox_messages
       WHERE company_id = ?1 AND id = ?2`,
    )
    .get(companyId, inboxId) as InboxRow | null;
}

function listIssueActivityRows(companyId: string, issueId: string) {
  return database
    .query(
      `SELECT id, company_id, goal_id, issue_id, agent_id, kind, title, body, created_at
       FROM issue_activity
       WHERE company_id = ?1 AND issue_id = ?2
       ORDER BY datetime(created_at) DESC`,
    )
    .all(companyId, issueId) as IssueActivityRow[];
}

function listAdapterUsageRows(companyId: string) {
  return database
    .query(
      `SELECT id, company_id, agent_id, goal_id, issue_id, adapter_kind, operation, model, prompt_tokens, completion_tokens, total_tokens, estimated_cost_usd, created_at
       FROM adapter_usage
       WHERE company_id = ?1
       ORDER BY datetime(created_at) DESC
       LIMIT 20`,
    )
    .all(companyId) as AdapterUsageRow[];
}

function isCurrentMonth(timestamp: string) {
  return timestamp.slice(0, 7) === new Date().toISOString().slice(0, 7);
}

function buildAgent(
  row: AgentRow,
  issues: Array<BoardIssue & { updatedAt: string }>,
): OrgAgent {
  const assignedIssues = issues.filter((issue) => issue.assigneeAgentId === row.id);
  const activeIssues = assignedIssues.filter((issue) => issue.lane !== "done");
  const workingIssues = activeIssues.filter((issue) =>
    ["in_progress", "review"].includes(issue.lane),
  );
  const blockedIssues = activeIssues.filter((issue) => issue.lane === "blocked");
  const planningIssues = activeIssues.filter((issue) =>
    ["backlog", "planned"].includes(issue.lane),
  );
  const averageProgress =
    assignedIssues.length > 0
      ? Math.round(
          assignedIssues.reduce((total, issue) => total + issue.progress, 0) /
            assignedIssues.length,
        )
      : 0;

  return {
    id: row.id,
    name: row.name,
    title: row.title,
    department: row.department,
    roleSummary: row.role_summary,
    reportsToId: row.reports_to_id,
    adapterKind: row.adapter_kind,
    budgetMonthlyUsd: row.budget_monthly_usd,
    autonomy: row.autonomy,
    status:
      blockedIssues.length > 0
        ? "blocked"
        : workingIssues.length > 0
          ? "working"
          : planningIssues.length > 0
            ? "planning"
            : "idle",
    model: row.model,
    activeTasks: activeIssues.length,
    progress: averageProgress,
  };
}

function buildTraffic(
  agents: OrgAgent[],
  issues: Array<BoardIssue & { updatedAt: string }>,
  inbox: InboxItem[],
): AgentTrafficSnapshot[] {
  return agents.map((agent) => {
    const assignedIssues = issues.filter((issue) => issue.assigneeAgentId === agent.id);
    const completedTasks = assignedIssues.filter((issue) => issue.lane === "done").length;
    const activeThreads = assignedIssues.filter((issue) => issue.lane !== "done").length;
    const inboxEscalations = inbox.filter(
      (message) =>
        message.fromAgentId === agent.id &&
        (message.kind === "decision" || message.kind === "risk"),
    ).length;
    const lastUpdate =
      assignedIssues
        .map((issue) => issue.updatedAt)
        .sort()
        .reverse()[0] ??
      inbox.find((message) => message.fromAgentId === agent.id)?.createdAt ??
      nowIso();

    return {
      id: `traffic-${agent.id}`,
      agentId: agent.id,
      completedTasks,
      activeThreads,
      inboxEscalations,
      costTodayUsd: roundCurrency(
        assignedIssues.reduce((total, issue) => total + issue.spentUsd, 0),
      ),
      utilization:
        activeThreads > 0 ? Math.min(95, 35 + activeThreads * 20 + agent.progress / 5) : 18,
      lastUpdate,
    };
  });
}

function buildMetrics(
  company: CompanyProfile,
  goal: CompanyGoal | null,
  agents: OrgAgent[],
  issues: BoardIssue[],
  inbox: InboxItem[],
  usage: AdapterUsageSnapshot[],
): DashboardMetrics {
  const currentMonthUsage = usage.filter((entry) => isCurrentMonth(entry.createdAt));
  const executionSpendUsd = roundCurrency(goal?.spentUsd ?? 0);
  const adapterSpendUsd = roundCurrency(
    currentMonthUsage.reduce((total, entry) => total + entry.estimatedCostUsd, 0),
  );
  const trackedSpendUsd = roundCurrency(executionSpendUsd + adapterSpendUsd);

  return {
    activeAgents: agents.filter((agent) => agent.activeTasks > 0).length,
    totalTasks: issues.length,
    completedTasks: issues.filter((issue) => issue.lane === "done").length,
    openInboxItems: inbox.filter((item) => item.status !== "closed").length,
    budgetCapUsd: goal?.budgetCapUsd ?? 0,
    budgetSpentUsd: trackedSpendUsd,
    budgetAllocatedUsd: roundCurrency(company.budgetAllocatedUsd),
    executionSpendUsd,
    adapterSpendUsd,
    trackedSpendUsd,
    adapterTokens: currentMonthUsage.reduce((total, entry) => total + entry.totalTokens, 0),
  };
}

function insertCompany(company: Omit<CompanyProfile, "budgetAllocatedUsd">) {
  database
    .query(
      `INSERT INTO company_profile (id, name, tagline, mission, governance_mode, monthly_budget_usd, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    )
    .run(
      company.id,
      company.name,
      company.tagline,
      company.mission,
      company.governanceMode,
      company.monthlyBudgetUsd,
      company.createdAt,
    );
}

function insertAgentRecord(
  companyId: string,
  agent: StoredAgentRecord,
) {
  database
    .query(
      `INSERT INTO agents (id, company_id, name, title, department, role_summary, reports_to_id, adapter_kind, budget_monthly_usd, hourly_burn_usd, autonomy, model, machine_target, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`,
    )
    .run(
      agent.id,
      companyId,
      agent.name,
      agent.title,
      agent.department,
      agent.roleSummary,
      agent.reportsToId,
      agent.adapterKind,
      agent.budgetMonthlyUsd,
      agent.hourlyBurnUsd,
      agent.autonomy,
      agent.model,
      agent.machineTarget,
      nowIso(),
    );
}

function insertGoalRecord(companyId: string, goal: CompanyGoal) {
  database
    .query(
      `INSERT INTO goals (id, company_id, title, description, target_metric, status, budget_cap_usd, spent_usd, created_at, approved_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
    )
    .run(
      goal.id,
      companyId,
      goal.title,
      goal.description,
      goal.targetMetric,
      goal.status,
      goal.budgetCapUsd,
      goal.spentUsd,
      goal.createdAt,
      goal.approvedAt,
    );
}

function insertIssueRecord(
  companyId: string,
  issue: BoardIssue & { sortOrder: number },
) {
  database
    .query(
      `INSERT INTO issues (id, company_id, goal_id, title, summary, lane, priority, assignee_agent_id, estimate_hours, spent_usd, progress, blocked_by_ids, milestone, sort_order, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`,
    )
    .run(
      issue.id,
      companyId,
      issue.goalId,
      issue.title,
      issue.summary,
      issue.lane,
      issue.priority,
      issue.assigneeAgentId,
      issue.estimateHours,
      issue.spentUsd,
      issue.progress,
      serializeIds(issue.blockedByIds),
      issue.milestone ? 1 : 0,
      issue.sortOrder,
      nowIso(),
    );
}

function insertInboxRecord(
  input: Omit<InboxItem, "id" | "createdAt"> & { companyId: string; goalId: string },
) {
  const duplicate = database
    .query(
      `SELECT id
       FROM inbox_messages
       WHERE company_id = ?1
         AND goal_id = ?2
         AND kind = ?3
         AND subject = ?4
         AND to_entity = ?5
         AND status != 'closed'
         AND ((issue_id IS NULL AND ?6 IS NULL) OR issue_id = ?7)
       LIMIT 1`,
    )
    .get(
      input.companyId,
      input.goalId,
      input.kind,
      input.subject,
      input.toEntity,
      input.issueId ?? null,
      input.issueId ?? null,
    ) as { id: string } | null;

  if (duplicate) {
    return;
  }

  database
    .query(
      `INSERT INTO inbox_messages (id, company_id, goal_id, issue_id, kind, status, subject, body, from_agent_id, to_entity, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
    )
    .run(
      crypto.randomUUID(),
      input.companyId,
      input.goalId,
      input.issueId ?? null,
      input.kind,
      input.status,
      input.subject,
      input.body,
      input.fromAgentId,
      input.toEntity,
      nowIso(),
    );
}

function closeInboxMessagesForIssue(companyId: string, issueId: string) {
  database
    .query(
      `UPDATE inbox_messages
       SET status = 'closed'
       WHERE company_id = ?1 AND issue_id = ?2 AND status != 'closed'`,
    )
    .run(companyId, issueId);
}

export function closeInboxItem(companyId: string, inboxId: string) {
  const row = getInboxRow(companyId, inboxId);

  if (!row) {
    return false;
  }

  database
    .query(
      `UPDATE inbox_messages
       SET status = 'closed'
       WHERE company_id = ?1 AND id = ?2`,
    )
    .run(companyId, inboxId);

  return true;
}

const respondToInboxReviewTransaction = database.transaction(
  (
    companyId: string,
    inboxId: string,
    input: {
      action: "approve" | "request_changes";
      feedback: string;
    },
  ) => {
    const inboxRow = getInboxRow(companyId, inboxId);

    if (!inboxRow) {
      return "not_found" as const;
    }

    if (
      inboxRow.status === "closed" ||
      inboxRow.kind !== "decision" ||
      inboxRow.to_entity !== "user" ||
      !inboxRow.issue_id
    ) {
      return "invalid" as const;
    }

    const issueRow = getIssueRow(companyId, inboxRow.issue_id);

    if (!issueRow || issueRow.lane !== "review") {
      return "conflict" as const;
    }

    const issue = rowToIssue(issueRow);
    const assignee = issue.assigneeAgentId
      ? listAgentRows(companyId).find((agent) => agent.id === issue.assigneeAgentId) ?? null
      : null;
    const nextLane = input.action === "approve" ? "done" : "in_progress";
    const nextProgress = input.action === "approve" ? 100 : Math.max(issue.progress, 80);

    database
      .query(
        `UPDATE inbox_messages
         SET status = 'closed'
         WHERE company_id = ?1 AND id = ?2`,
      )
      .run(companyId, inboxId);

    updateIssue(companyId, issue.id, {
      lane: nextLane,
      progress: nextProgress,
      updated_at: nowIso(),
    });

    insertIssueActivityRecord({
      companyId,
      goalId: issue.goalId,
      issueId: issue.id,
      agentId: issue.assigneeAgentId,
      kind: "review",
      title: input.action === "approve" ? "Review approved" : "Changes requested",
      body: buildReviewResponseBody({
        action: input.action,
        assignee,
        feedback: input.feedback,
      }),
    });

    if (input.action === "approve") {
      insertIssueActivityRecord({
        companyId,
        goalId: issue.goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "delivery",
        title: "Workstream delivered",
        body: buildDeliveryActivityBody(assignee),
      });
      closeInboxMessagesForIssue(companyId, issue.id);
    } else {
      insertIssueActivityRecord({
        companyId,
        goalId: issue.goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "status",
        title: "Execution resumed",
        body: "This workstream is back in execution with updated review feedback.",
      });
    }

    const goalRow = getGoalRow(companyId, issue.goalId);
    if (goalRow) {
      refreshGoalRollup(companyId, rowToGoal(goalRow));
    }

    return "ok" as const;
  },
);

export function respondToInboxReview(
  companyId: string,
  inboxId: string,
  input: {
    action: "approve" | "request_changes";
    feedback: string;
  },
) {
  return respondToInboxReviewTransaction(companyId, inboxId, input);
}

function insertIssueActivityRecord(
  input: Omit<IssueActivityItem, "id" | "createdAt"> & { companyId: string },
) {
  database
    .query(
      `INSERT INTO issue_activity (id, company_id, goal_id, issue_id, agent_id, kind, title, body, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
    )
    .run(
      crypto.randomUUID(),
      input.companyId,
      input.goalId,
      input.issueId,
      input.agentId,
      input.kind,
      input.title,
      input.body,
      nowIso(),
    );
}

function insertAdapterUsageRecord(
  input: {
    companyId: string | null;
    agentId?: string | null;
    goalId?: string | null;
    issueId?: string | null;
    adapterKind: AdapterUsageSnapshot["adapterKind"];
    operation: AdapterUsageOperation;
  } & AdapterUsageEstimate,
) {
  database
    .query(
      `INSERT INTO adapter_usage (id, company_id, agent_id, goal_id, issue_id, adapter_kind, operation, model, prompt_tokens, completion_tokens, total_tokens, estimated_cost_usd, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`,
    )
    .run(
      crypto.randomUUID(),
      input.companyId,
      input.agentId ?? null,
      input.goalId ?? null,
      input.issueId ?? null,
      input.adapterKind,
      input.operation,
      input.model,
      input.promptTokens,
      input.completionTokens,
      input.totalTokens,
      Math.round(input.estimatedCostUsd * 100000) / 100000,
      nowIso(),
    );
}

function getDecoratedAgents(companyId: string, goalId: string | null) {
  const issueRows = goalId ? listIssueRows(companyId, goalId).map(rowToIssue) : [];
  return listAgentRows(companyId).map((row) => buildAgent(row, issueRows));
}

function buildCompanyProfile(companyId: string) {
  const row = getCompanyRow(companyId);

  if (!row) {
    return null;
  }

  const company = rowToCompany(row);
  const budgetAllocatedUsd = roundCurrency(
    listAgentRows(companyId).reduce((total, agent) => total + agent.budget_monthly_usd, 0),
  );

  return {
    ...company,
    budgetAllocatedUsd,
  };
}

function companyExists(companyId: string) {
  return getCompanyRow(companyId) !== null;
}

function textForLeadMatch(row: Pick<AgentRow, "title" | "department" | "role_summary">) {
  return `${row.title} ${row.department} ${row.role_summary}`.toLowerCase();
}

function findLeadAgentRow(companyId: string) {
  const rows = listAgentRows(companyId);
  const rootRows = rows.filter((row) => !row.reports_to_id);
  const candidates = rootRows.length > 0 ? rootRows : rows;
  const leadPatterns = ["ceo", "founder", "chief", "president"];

  for (const pattern of leadPatterns) {
    const matched = candidates.find((row) => textForLeadMatch(row).includes(pattern));
    if (matched) {
      return matched;
    }
  }

  return candidates[0] ?? null;
}

function labelForAssignee(
  assignee: Pick<AgentRow, "name" | "title"> | Pick<OrgAgent, "name" | "title"> | null | undefined,
) {
  if (!assignee) {
    return "The assigned role";
  }

  return `${assignee.title} (${assignee.name})`;
}

function buildProgressActivityBody(
  issue: BoardIssue,
  assignee: Pick<AgentRow, "name" | "title"> | Pick<OrgAgent, "name" | "title"> | null | undefined,
  nextProgress: number,
) {
  return `${labelForAssignee(assignee)} pushed this workstream to ${nextProgress}% and is working against the current brief: ${issue.summary}`;
}

function buildReviewActivityBody(
  assignee: Pick<AgentRow, "name" | "title"> | Pick<OrgAgent, "name" | "title"> | null | undefined,
) {
  return `${labelForAssignee(assignee)} reached a checkpoint and prepared a reviewable draft for the squad lead.`;
}

function buildReviewResponseBody(input: {
  action: "approve" | "request_changes";
  assignee:
    | Pick<AgentRow, "name" | "title">
    | Pick<OrgAgent, "name" | "title">
    | null
    | undefined;
  feedback?: string;
}) {
  const base =
    input.action === "approve"
      ? `${labelForAssignee(input.assignee)} received approval and this workstream is accepted.`
      : `${labelForAssignee(input.assignee)} received review feedback and should revise this workstream before resubmitting.`;

  const feedback = input.feedback?.trim();

  return feedback ? `${base}\n\nFeedback\n${feedback}` : base;
}

function buildDeliveryActivityBody(
  assignee: Pick<AgentRow, "name" | "title"> | Pick<OrgAgent, "name" | "title"> | null | undefined,
) {
  return `${labelForAssignee(assignee)} completed this workstream and handed the output back to the squad.`;
}

function governancePolicy(mode: GovernanceMode) {
  return {
    "tight-control": {
      progressStep: 25,
      reviewStep: 15,
      startLimit: 1,
      reviewGate: (issue: BoardIssue) => issue.lane === "in_progress" || issue.lane === "review",
    },
    "milestone-approvals": {
      progressStep: 40,
      reviewStep: 25,
      startLimit: 2,
      reviewGate: (issue: BoardIssue) => issue.milestone || issue.priority === "critical",
    },
    "high-autonomy": {
      progressStep: 55,
      reviewStep: 30,
      startLimit: 3,
      reviewGate: (issue: BoardIssue) => issue.milestone && issue.priority === "critical",
    },
  }[mode];
}

export function listCompanies() {
  return listCompanyRows().map(rowToCompanySummary);
}

export function createCompany(input: CreateCompanyInput) {
  const company = {
    id: crypto.randomUUID(),
    name: input.name,
    tagline: input.tagline,
    mission: input.mission,
    governanceMode: input.governanceMode,
    monthlyBudgetUsd: roundCurrency(input.monthlyBudgetUsd),
    createdAt: nowIso(),
  };

  insertCompany(company);
  return buildCompanyProfile(company.id);
}

export function updateCompany(companyId: string, input: CreateCompanyInput) {
  if (!companyExists(companyId)) {
    return null;
  }

  database
    .query(
      `UPDATE company_profile
       SET name = ?1,
           tagline = ?2,
           mission = ?3,
           governance_mode = ?4,
           monthly_budget_usd = ?5
       WHERE id = ?6`,
    )
    .run(
      input.name,
      input.tagline,
      input.mission,
      input.governanceMode,
      roundCurrency(input.monthlyBudgetUsd),
      companyId,
    );

  return buildCompanyProfile(companyId);
}

export async function loadDashboardData(companyId: string): Promise<DashboardData | null> {
  const company = buildCompanyProfile(companyId);

  if (!company) {
    return null;
  }

  const goalRow = getCurrentGoalRow(companyId);
  const goal = goalRow ? rowToGoal(goalRow) : null;
  const issues = goal ? listIssueRows(companyId, goal.id).map(rowToIssue) : [];
  const inbox = goal ? listInboxRows(companyId, goal.id).map(rowToInbox) : [];
  const usage = listAdapterUsageRows(companyId).map(rowToAdapterUsage);
  const agents = listAgentRows(companyId).map((row) => buildAgent(row, issues));
  const traffic = buildTraffic(agents, issues, inbox);
  const metrics = buildMetrics(company, goal, agents, issues, inbox, usage);
  const adapterStatuses = await discoverAllAdapters();

  return {
    company,
    metrics,
    goal,
    agents,
    issues,
    inbox,
    traffic,
    adapters: adapterStatuses,
    usage,
  };
}

export function getIssueActivity(companyId: string, issueId: string) {
  const issueRow = getIssueRow(companyId, issueId);

  if (!issueRow) {
    return null;
  }

  const issue = rowToIssue(issueRow);
  const rows = listIssueActivityRows(companyId, issueId).map(rowToIssueActivity);

  if (rows.length > 0) {
    return rows;
  }

  const assignee = issue.assigneeAgentId
    ? listAgentRows(companyId).find((agent) => agent.id === issue.assigneeAgentId) ?? null
    : null;
  const laneLabel = issue.lane.replace("_", " ");

  return [
    {
      id: `snapshot-${issue.id}`,
      goalId: issue.goalId,
      issueId: issue.id,
      agentId: issue.assigneeAgentId,
      kind: "status",
      title: `Current ${laneLabel}`,
      body: `${labelForAssignee(assignee)} owns this workstream. ${issue.progress}% complete. ${issue.summary}`,
      createdAt: issueRow.updated_at,
    },
  ] satisfies IssueActivityItem[];
}

export function recordAdapterUsage(
  input: {
    companyId: string | null;
    agentId?: string | null;
    goalId?: string | null;
    issueId?: string | null;
    adapterKind: AdapterUsageSnapshot["adapterKind"];
    operation: AdapterUsageOperation;
  } & AdapterUsageEstimate,
) {
  insertAdapterUsageRecord(input);
}

export function createAgent(companyId: string, input: CreateAgentInput) {
  if (!companyExists(companyId)) {
    return null;
  }

  const agent: StoredAgentRecord = {
    id: crypto.randomUUID(),
    name: input.name,
    title: input.title,
    department: input.department,
    roleSummary: input.roleSummary,
    reportsToId: input.reportsToId ?? null,
    adapterKind: input.adapterKind,
    budgetMonthlyUsd: roundCurrency(input.budgetMonthlyUsd),
    hourlyBurnUsd: estimateHourlyBurnUsd(input.budgetMonthlyUsd),
    autonomy: input.autonomy,
    model: input.model,
    machineTarget: deriveAgentMachineTarget(input.adapterKind),
  };

  insertAgentRecord(companyId, agent);
  return buildAgent(
    {
      id: agent.id,
      company_id: companyId,
      name: agent.name,
      title: agent.title,
      department: agent.department,
      role_summary: agent.roleSummary,
      reports_to_id: agent.reportsToId,
      adapter_kind: agent.adapterKind,
      budget_monthly_usd: agent.budgetMonthlyUsd,
      hourly_burn_usd: agent.hourlyBurnUsd,
      autonomy: agent.autonomy,
      model: agent.model,
      machine_target: agent.machineTarget,
      created_at: nowIso(),
    },
    [],
  );
}

const createCompanyWithFounderTransaction = database.transaction(
  (
    companyInput: CreateCompanyInput,
    founderInput: CommitCompanyOnboardingInput["founder"],
    adapterKind: OrgAgent["adapterKind"],
  ) => {
    const companyId = crypto.randomUUID();
    const founderId = crypto.randomUUID();

    insertCompany({
      id: companyId,
      name: companyInput.name,
      tagline: companyInput.tagline,
      mission: companyInput.mission,
      governanceMode: companyInput.governanceMode,
      monthlyBudgetUsd: roundCurrency(companyInput.monthlyBudgetUsd),
      createdAt: nowIso(),
    });

    insertAgentRecord(companyId, {
      id: founderId,
      name: founderInput.name,
      title: founderInput.title,
      department: founderInput.department,
      roleSummary: founderInput.roleSummary,
      reportsToId: null,
      adapterKind,
      budgetMonthlyUsd: roundCurrency(founderInput.budgetMonthlyUsd),
      hourlyBurnUsd: estimateHourlyBurnUsd(founderInput.budgetMonthlyUsd),
      autonomy: founderInput.autonomy,
      model: founderInput.model,
      machineTarget: deriveAgentMachineTarget(adapterKind),
    });

    return { companyId, founderId };
  },
);

export function createCompanyWithFounder(
  input: CommitCompanyOnboardingInput,
): OnboardingCommitResult {
  const { companyId, founderId } = createCompanyWithFounderTransaction(
    input.company,
    input.founder,
    input.adapterKind,
  );
  const company = buildCompanyProfile(companyId);
  const founderRow = listAgentRows(companyId).find((agent) => agent.id === founderId);

  if (!company || !founderRow) {
    throw new Error("Unable to commit company onboarding.");
  }

  return {
    company,
    founder: buildAgent(founderRow, []),
  };
}

export function createGoal(companyId: string, input: CreateGoalInput) {
  if (!companyExists(companyId)) {
    return null;
  }

  const goal: CompanyGoal = {
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    targetMetric: input.targetMetric,
    status: "draft",
    budgetCapUsd: roundCurrency(input.budgetCapUsd),
    spentUsd: 0,
    createdAt: nowIso(),
    approvedAt: null,
  };

  insertGoalRecord(companyId, goal);

  const agents = getDecoratedAgents(companyId, null);
  const issues = generateGoalIssues(goal, agents);
  issues.forEach((issue) => {
    insertIssueRecord(companyId, issue);
    insertIssueActivityRecord({
      companyId,
      goalId: issue.goalId,
      issueId: issue.id,
      agentId: issue.assigneeAgentId,
      kind: "note",
      title: "Workstream created",
      body: issue.summary,
    });
  });
  return goal;
}

export function reassignGoalWork(companyId: string, goalId: string) {
  const goalRow = getGoalRow(companyId, goalId);

  if (!goalRow) {
    return null;
  }

  const goal = rowToGoal(goalRow);
  const currentIssues = listIssueRows(companyId, goalId).map(rowToIssue);

  if (currentIssues.length === 0) {
    return goal;
  }

  const agentRows = listAgentRows(companyId);
  const agentMap = new Map(agentRows.map((row) => [row.id, row]));
  const agents = getDecoratedAgents(companyId, goalId);
  const plannedIssues = generateGoalIssues(goal, agents);
  const existingIssuesByTitle = new Map(currentIssues.map((issue) => [issue.title, issue]));
  const plannedIssuesById = new Map(plannedIssues.map((issue) => [issue.id, issue]));
  let updatedCount = 0;

  for (const currentIssue of currentIssues) {
    if (currentIssue.lane === "done") {
      continue;
    }

    const plannedIssue = plannedIssues.find((issue) => issue.title === currentIssue.title);

    if (!plannedIssue) {
      continue;
    }

    const nextBlockedByIds = plannedIssue.blockedByIds
      .map((dependencyId) => plannedIssuesById.get(dependencyId))
      .map((dependency) => (dependency ? existingIssuesByTitle.get(dependency.title)?.id ?? null : null))
      .filter((dependencyId): dependencyId is string => Boolean(dependencyId));

    if (
      currentIssue.assigneeAgentId === plannedIssue.assigneeAgentId &&
      sameIdList(currentIssue.blockedByIds, nextBlockedByIds)
    ) {
      continue;
    }

    updateIssuePlan(companyId, currentIssue.id, {
      assignee_agent_id: plannedIssue.assigneeAgentId,
      blocked_by_ids: serializeIds(nextBlockedByIds),
      updated_at: nowIso(),
    });

    const nextAssignee = plannedIssue.assigneeAgentId
      ? agentMap.get(plannedIssue.assigneeAgentId) ?? null
      : null;
    const previousAssignee = currentIssue.assigneeAgentId
      ? agentMap.get(currentIssue.assigneeAgentId) ?? null
      : null;
    const assignmentChanged = currentIssue.assigneeAgentId !== plannedIssue.assigneeAgentId;
    const dependencyChanged = !sameIdList(currentIssue.blockedByIds, nextBlockedByIds);

    insertIssueActivityRecord({
      companyId,
      goalId,
      issueId: currentIssue.id,
      agentId: plannedIssue.assigneeAgentId,
      kind: "assignment",
      title: assignmentChanged ? "Assignment refreshed" : "Planning refreshed",
      body: assignmentChanged
        ? `Moved from ${labelForAssignee(previousAssignee)} to ${labelForAssignee(nextAssignee)} to better match the current squad structure.${dependencyChanged ? ` Dependencies were also refreshed.` : ""}`
        : `Dependencies were refreshed to reflect the current squad plan.`,
    });
    updatedCount += 1;
  }

  return goal;
}

function allDependenciesComplete(
  issue: BoardIssue,
  issuesById: Map<string, BoardIssue & { updatedAt: string }>,
) {
  return issue.blockedByIds.every((dependencyId) => {
    const dependency = issuesById.get(dependencyId);
    return dependency?.lane === "done";
  });
}

function updateIssue(
  companyId: string,
  issueId: string,
  updates: Partial<Pick<IssueRow, "lane" | "progress" | "spent_usd" | "updated_at">>,
) {
  const fields = Object.entries(updates);

  if (fields.length === 0) {
    return;
  }

  const setClause = fields.map(([key], index) => `${key} = ?${index + 1}`).join(", ");
  const values = fields.map(([, value]) => value);

  database
    .query(`UPDATE issues SET ${setClause} WHERE company_id = ?${fields.length + 1} AND id = ?${fields.length + 2}`)
    .run(...values, companyId, issueId);
}

function updateIssuePlan(
  companyId: string,
  issueId: string,
  updates: Partial<Pick<IssueRow, "assignee_agent_id" | "blocked_by_ids" | "updated_at">>,
) {
  const fields = Object.entries(updates);

  if (fields.length === 0) {
    return;
  }

  const setClause = fields.map(([key], index) => `${key} = ?${index + 1}`).join(", ");
  const values = fields.map(([, value]) => value);

  database
    .query(`UPDATE issues SET ${setClause} WHERE company_id = ?${fields.length + 1} AND id = ?${fields.length + 2}`)
    .run(...values, companyId, issueId);
}

function sameIdList(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function synchronizeIssueBlockers(
  companyId: string,
  goalId: string,
  issues: Array<BoardIssue & { updatedAt: string }>,
) {
  const issuesById = new Map(issues.map((issue) => [issue.id, issue]));

  for (const issue of issues) {
    if (issue.lane === "done") {
      continue;
    }

    const ready = allDependenciesComplete(issue, issuesById);

    if (!ready && issue.lane !== "blocked") {
      updateIssue(companyId, issue.id, {
        lane: "blocked",
        updated_at: nowIso(),
      });
    }

    if (ready && issue.lane === "blocked") {
      updateIssue(companyId, issue.id, {
        lane: "planned",
        updated_at: nowIso(),
      });
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "status",
        title: "Unblocked",
        body: "Dependencies are complete. This workstream is ready to move again.",
      });
    }
  }
}

function refreshGoalRollup(companyId: string, goal: CompanyGoal) {
  const refreshedIssues = listIssueRows(companyId, goal.id).map(rowToIssue);
  const spentUsd = roundCurrency(
    refreshedIssues.reduce((total, issue) => total + issue.spentUsd, 0),
  );
  const isComplete =
    refreshedIssues.length > 0 && refreshedIssues.every((issue) => issue.lane === "done");
  const nextStatus = isComplete ? "completed" : "executing";
  const approvedAt = goal.approvedAt ?? nowIso();

  database
    .query(
      `UPDATE goals
       SET status = ?1, approved_at = ?2, spent_usd = ?3
       WHERE company_id = ?4 AND id = ?5`,
    )
    .run(nextStatus, approvedAt, spentUsd, companyId, goal.id);
}

async function executeIssueRun(input: {
  agent: OrgAgent;
  company: CompanyProfile;
  goal: CompanyGoal;
  issue: BoardIssue;
  dependencies: BoardIssue[];
  recentActivity: IssueActivityItem[];
}) {
  const adapter = getAdapterByKind(input.agent.adapterKind);

  if (!adapter) {
    throw new Error(`No adapter is registered for ${input.agent.adapterKind}.`);
  }

  const result = await adapter.invokePrompt({
    jsonSchema: issueExecutionOutputJsonSchema,
    model: input.agent.model,
    prompt: buildIssueExecutionPrompt(input),
    systemPrompt: buildIssueExecutionSystemPrompt(),
    workingDirectory: workspaceRoot,
  });
  const payload = findExecutionPayload(result.stdout);

  if (!payload) {
    throw new Error(
      buildExecutionFailureBody({
        adapterLabel: adapter.label,
        stderr: result.stderr,
        stdout: result.stdout,
      }),
    );
  }

  return {
    adapter,
    result: normalizeIssueExecutionResult(input.issue, payload, result),
    runtime: result,
  };
}

export async function runGoalCycle(companyId: string, goalId: string) {
  const goalRow = getGoalRow(companyId, goalId);

  if (!goalRow) {
    return null;
  }

  const goal = rowToGoal(goalRow);
  const company = buildCompanyProfile(companyId);

  if (goal.status === "completed") {
    return goal;
  }

  const agentRows = listAgentRows(companyId);
  const fullAgentMap = new Map(agentRows.map((row) => [row.id, row]));
  const agentMap = new Map(
    agentRows.map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        budgetMonthlyUsd: row.budget_monthly_usd,
        title: row.title,
      },
    ]),
  );
  const policy = governancePolicy(company?.governanceMode ?? "milestone-approvals");

  let issues = listIssueRows(companyId, goalId).map(rowToIssue);
  synchronizeIssueBlockers(companyId, goalId, issues);

  issues = listIssueRows(companyId, goalId).map(rowToIssue);
  let issuesById = new Map(issues.map((issue) => [issue.id, issue]));

  let activeIssues = issues.filter((issue) =>
    ["in_progress", "review"].includes(issue.lane),
  );

  if (activeIssues.length === 0) {
    const candidates = issues
      .filter(
        (issue) =>
          ["backlog", "planned"].includes(issue.lane) &&
          allDependenciesComplete(issue, issuesById),
      )
      .sort((left, right) => {
        const priorityCompare = priorityWeight(left.priority) - priorityWeight(right.priority);
        if (priorityCompare !== 0) {
          return priorityCompare;
        }

        return left.sortOrder - right.sortOrder;
      })
      .slice(0, policy.startLimit);

    for (const issue of candidates) {
      updateIssue(companyId, issue.id, {
        lane: "in_progress",
        progress: Math.max(issue.progress, 30),
        updated_at: nowIso(),
      });
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "status",
        title: "Execution started",
        body: `${labelForAssignee(issue.assigneeAgentId ? agentMap.get(issue.assigneeAgentId) ?? null : null)} picked up this workstream and started moving on the brief.`,
      });
    }

    activeIssues = listIssueRows(companyId, goalId)
      .map(rowToIssue)
      .filter((issue) => ["in_progress", "review"].includes(issue.lane));
  }

  for (const issue of activeIssues.slice(0, policy.startLimit)) {
    const assignee = issue.assigneeAgentId ? agentMap.get(issue.assigneeAgentId) : null;
    const agentRow = issue.assigneeAgentId ? fullAgentMap.get(issue.assigneeAgentId) ?? null : null;

    if (!agentRow || !company) {
      updateIssue(companyId, issue.id, {
        lane: "blocked",
        updated_at: nowIso(),
      });
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "note",
        title: "Execution blocked",
        body: "This workstream cannot run because no valid assignee or company context is available.",
      });
      continue;
    }

    const agent = buildAgent(agentRow, issues);
    const dependencies = issue.blockedByIds
      .map((dependencyId) => issuesById.get(dependencyId))
      .filter(Boolean) as BoardIssue[];
    const recentActivity = listIssueActivityRows(companyId, issue.id)
      .map(rowToIssueActivity)
      .slice(0, 5);

    try {
      const execution = await executeIssueRun({
        agent,
        company,
        goal,
        issue,
        dependencies,
        recentActivity,
      });
      const nextLane = execution.result.status;
      const nextProgress =
        nextLane === "done"
          ? 100
          : nextLane === "review"
            ? Math.max(execution.result.progress, 80)
            : execution.result.progress;
      const costIncrement = roundCurrency(execution.runtime.estimatedCostUsd);

      updateIssue(companyId, issue.id, {
        lane: nextLane,
        progress: nextProgress,
        spent_usd: roundCurrency(issue.spentUsd + costIncrement),
        updated_at: nowIso(),
      });
      insertAdapterUsageRecord({
        agentId: issue.assigneeAgentId,
        companyId,
        goalId,
        issueId: issue.id,
        adapterKind: agent.adapterKind,
        operation: "issue-execution",
        ...execution.result.usage,
      });
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "note",
        title: "Agent update",
        body: buildExecutionActivityBody(execution.result),
      });

      if (nextLane === "done") {
        insertIssueActivityRecord({
          companyId,
          goalId,
          issueId: issue.id,
          agentId: issue.assigneeAgentId,
          kind: "delivery",
          title: "Workstream delivered",
          body: buildDeliveryActivityBody(assignee ?? null),
        });
      } else if (nextLane === "review") {
        insertIssueActivityRecord({
          companyId,
          goalId,
          issueId: issue.id,
          agentId: issue.assigneeAgentId,
          kind: "review",
          title: "Ready for review",
          body: buildReviewActivityBody(assignee ?? null),
        });
      } else if (nextLane === "blocked") {
        insertIssueActivityRecord({
          companyId,
          goalId,
          issueId: issue.id,
          agentId: issue.assigneeAgentId,
          kind: "status",
          title: "Execution blocked",
          body:
            execution.result.blockingReason ||
            "This workstream needs a decision or upstream input before it can continue.",
        });
      } else if (nextProgress > issue.progress) {
        insertIssueActivityRecord({
          companyId,
          goalId,
          issueId: issue.id,
          agentId: issue.assigneeAgentId,
          kind: "status",
          title: "Progress update",
          body: buildProgressActivityBody(issue, assignee ?? null, nextProgress),
        });
      }

      if (execution.result.userMessage) {
        insertInboxRecord({
          companyId,
          goalId,
          issueId: issue.id,
          kind: execution.result.userMessage.kind,
          status: "open",
          subject: execution.result.userMessage.subject,
          body: execution.result.userMessage.body,
          fromAgentId: issue.assigneeAgentId,
          toEntity: "user",
        });
      } else if (nextLane === "review" && policy.reviewGate(issue)) {
        insertInboxRecord({
          companyId,
          goalId,
          issueId: issue.id,
          kind: "decision",
          status: "open",
          subject: `${issue.title} is ready for review`,
          body: `${assignee?.title ?? "The assigned agent"} reached a checkpoint and is asking for a quick directional review before finalizing.`,
          fromAgentId: issue.assigneeAgentId,
          toEntity: "user",
        });
      }

      if (nextLane === "done") {
        closeInboxMessagesForIssue(companyId, issue.id);
      }
    } catch (error) {
      updateIssue(companyId, issue.id, {
        lane: "blocked",
        updated_at: nowIso(),
      });
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId: issue.id,
        agentId: issue.assigneeAgentId,
        kind: "note",
        title: "Execution failed",
        body:
          error instanceof Error
            ? truncate(error.message, 2_400)
            : "The assigned adapter failed to execute this workstream.",
      });
      insertInboxRecord({
        companyId,
        goalId,
        issueId: issue.id,
        kind: "risk",
        status: "open",
        subject: `${issue.title} needs attention`,
        body:
          error instanceof Error
            ? truncate(error.message, 600)
            : "The assigned adapter failed to execute this workstream.",
        fromAgentId: issue.assigneeAgentId,
        toEntity: "user",
      });
    }
  }

  synchronizeIssueBlockers(companyId, goalId, listIssueRows(companyId, goalId).map(rowToIssue));
  refreshGoalRollup(companyId, goal);

  const nextGoalRow = getGoalRow(companyId, goalId);
  return nextGoalRow ? rowToGoal(nextGoalRow) : null;
}

function normalizeMovedIssueProgress(issue: BoardIssue, nextLane: BoardIssue["lane"]) {
  if (nextLane === "done") {
    return 100;
  }

  if (nextLane === "review") {
    return Math.max(issue.progress, 85);
  }

  if (nextLane === "in_progress") {
    return Math.max(issue.progress, 30);
  }

  if (nextLane === "planned") {
    return Math.min(issue.progress, 25);
  }

  if (nextLane === "backlog") {
    return Math.min(issue.progress, 10);
  }

  return issue.progress;
}

const updateIssuePlacementTransaction = database.transaction(
  (
    companyId: string,
    goalId: string,
    issueId: string,
    input: UpdateIssuePlacementInput,
  ) => {
    const allIssues = listIssueRows(companyId, goalId).map(rowToIssue);
    const movingIssue = allIssues.find((issue) => issue.id === issueId);

    if (!movingIssue) {
      return false;
    }

    const laneMap = new Map<BoardIssue["lane"], BoardIssue[]>(
      lanes.map((lane) => [lane, []]),
    );

    for (const issue of allIssues) {
      if (issue.id === issueId) {
        continue;
      }

      laneMap.get(issue.lane)?.push(issue);
    }

    const movedIssue: BoardIssue = {
      ...movingIssue,
      lane: input.lane,
      progress: normalizeMovedIssueProgress(movingIssue, input.lane),
    };
    const targetLaneIssues = laneMap.get(input.lane) ?? [];
    const clampedPosition = Math.max(0, Math.min(input.position, targetLaneIssues.length));
    targetLaneIssues.splice(clampedPosition, 0, movedIssue);

    let sortOrder = 1;

    for (const lane of lanes) {
      const issues = laneMap.get(lane) ?? [];

      for (const issue of issues) {
        database
          .query(
            `UPDATE issues
             SET lane = ?1,
                 progress = ?2,
                 sort_order = ?3,
                 updated_at = ?4
             WHERE company_id = ?5 AND id = ?6`,
          )
          .run(
            issue.lane,
            issue.progress,
            sortOrder,
            nowIso(),
            companyId,
            issue.id,
          );

        sortOrder += 1;
      }
    }

    if (movingIssue.lane !== movedIssue.lane) {
      insertIssueActivityRecord({
        companyId,
        goalId,
        issueId,
        agentId: movingIssue.assigneeAgentId,
        kind: "note",
        title: "Board updated",
        body: `Moved from ${movingIssue.lane.replace("_", " ")} to ${movedIssue.lane.replace("_", " ")}.`,
      });
    }

    if (movedIssue.lane === "done") {
      closeInboxMessagesForIssue(companyId, issueId);
    }

    return true;
  },
);

export function updateIssuePlacement(
  companyId: string,
  issueId: string,
  input: UpdateIssuePlacementInput,
) {
  const issueRow = getIssueRow(companyId, issueId);

  if (!issueRow) {
    return null;
  }

  const updated = updateIssuePlacementTransaction(
    companyId,
    issueRow.goal_id,
    issueId,
    input,
  );

  return updated ? { issueId } : null;
}

export function resetDatabase() {
  try {
    database.close();
  } catch (error) {
    console.error("Unable to close database cleanly", error);
  }

  rmSync(databasePath, { force: true });
  rmSync(`${databasePath}-shm`, { force: true });
  rmSync(`${databasePath}-wal`, { force: true });
}
