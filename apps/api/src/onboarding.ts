import { resolve } from "node:path";
import {
  adapterKinds,
  agentRoleDraftSchema,
  autonomyLevels,
  commitCompanyOnboardingInputSchema,
  companyOnboardingDraftSchema,
  createAgentDraftInputSchema,
  createGoalDraftInputSchema,
  createCompanyDraftInputSchema,
  governanceModeDescriptions,
  governanceModeLabels,
  governanceModes,
  normalizeGovernanceMode,
  type AgentRoleDraft,
  type AgentRoleDraftInput,
  type AdapterKind,
  type AdapterUsageEstimate,
  type CommitCompanyOnboardingInput,
  type CompanyOnboardingDraft,
  type CompanyProfile,
  type CreateAgentDraftInput,
  type CreateCompanyInput,
  type CreateCompanyDraftInput,
  type CreateGoalDraftInput,
  type CreateGoalInput,
  type FounderDraftInput,
  type GoalIssueDraft,
  type GoalPlanDraft,
  type OnboardingChatMessage,
  type OrgAgent,
  goalPlanDraftSchema,
} from "@squadron/shared";
import { getAdapterByKind } from "./adapters";
import { generateGoalIssues } from "./planner";

const workspaceRoot = resolve(import.meta.dir, "../../..");

type DraftGenerationResult<TDraft> = {
  draft: TDraft;
  usage: AdapterUsageEstimate;
};

const onboardingOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["assistantSummary", "company", "founder"],
  properties: {
    assistantSummary: { type: ["string", "null"] },
    company: {
      type: "object",
      additionalProperties: false,
      required: [
        "name",
        "tagline",
        "mission",
        "governanceMode",
        "monthlyBudgetUsd",
      ],
      properties: {
        name: { type: "string" },
        tagline: { type: "string" },
        mission: { type: "string" },
        governanceMode: { type: "string", enum: [...governanceModes] },
        monthlyBudgetUsd: { type: "number" },
      },
    },
    founder: {
      type: "object",
      additionalProperties: false,
      required: [
        "name",
        "title",
        "department",
        "roleSummary",
        "budgetMonthlyUsd",
        "autonomy",
        "model",
      ],
      properties: {
        name: { type: "string" },
        title: { type: "string" },
        department: { type: "string" },
        roleSummary: { type: "string" },
        budgetMonthlyUsd: { type: "number" },
        autonomy: { type: "string", enum: [...autonomyLevels] },
        model: { type: "string" },
      },
    },
  },
} as const satisfies Record<string, unknown>;

const agentRoleOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["assistantSummary", "role"],
  properties: {
    assistantSummary: { type: ["string", "null"] },
    role: {
      type: "object",
      additionalProperties: false,
      required: [
        "name",
        "title",
        "department",
        "roleSummary",
        "reportsToId",
        "budgetMonthlyUsd",
        "autonomy",
        "model",
      ],
      properties: {
        name: { type: "string" },
        title: { type: "string" },
        department: { type: "string" },
        roleSummary: { type: "string" },
        reportsToId: { type: ["string", "null"] },
        budgetMonthlyUsd: { type: "number" },
        autonomy: { type: "string", enum: [...autonomyLevels] },
        model: { type: "string" },
      },
    },
  },
} as const satisfies Record<string, unknown>;

const goalDraftOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["assistantSummary", "questions", "goal"],
  properties: {
    assistantSummary: { type: ["string", "null"] },
    questions: {
      type: "array",
      items: { type: "string" },
      maxItems: 5,
    },
    goal: {
      type: "object",
      additionalProperties: false,
      required: ["title", "description", "targetMetric", "budgetCapUsd"],
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        targetMetric: { type: "string" },
        budgetCapUsd: { type: "number" },
      },
    },
  },
} as const satisfies Record<string, unknown>;

const adapterDefaults: Record<AdapterKind, { founderName: string }> = {
  "claude-code": {
    founderName: "Founding CEO",
  },
  codex: {
    founderName: "Founding CEO",
  },
  "copilot-cli": {
    founderName: "Founding CEO",
  },
  langchain: {
    founderName: "Founding CEO",
  },
};

const adapterNarrativePatterns = [
  /\b(?:codex|claude code|copilot cli|langchain(?: deepagents)?|deepagents)\s*-\s*driven\b/gi,
  /\b(?:codex|claude code|copilot cli|langchain(?: deepagents)?|deepagents)-driven\b/gi,
  /\b(?:using|via|through|with)\s+(?:the\s+)?(?:codex|claude code|copilot cli|langchain(?: deepagents)?|deepagents)(?:\s+cli)?(?:\s+runtime)?(?:\s+workspace)?\b/gi,
  /\b(?:codex|claude code|copilot cli|langchain(?: deepagents)?|deepagents)\b/gi,
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.slice(0, maxLength).trim() : value;
}

function stripAnsi(value: string) {
  return value.replace(/\u001B\[[0-9;]*m/g, "");
}

function scrubAdapterNarrative(text: string) {
  let next = text;

  for (const pattern of adapterNarrativePatterns) {
    next = next.replace(pattern, (match) =>
      match.toLowerCase().includes("driven") ? "automated" : "",
    );
  }

  return next
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+-\s+/g, " ")
    .trim();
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
  const trimmed = text.trim();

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

function findDraftPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    const parsed = parseJsonLoose(value);
    return parsed ? findDraftPayload(parsed) : null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const candidate = findDraftPayload(item);
      if (candidate) {
        return candidate;
      }
    }

    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  if ("company" in value || "founder" in value || "role" in value || "goal" in value) {
    return value;
  }

  for (const key of ["result", "output", "content", "message", "response", "text"]) {
    const candidate = findDraftPayload(value[key]);
    if (candidate) {
      return candidate;
    }
  }

  for (const nested of Object.values(value)) {
    const candidate = findDraftPayload(nested);
    if (candidate) {
      return candidate;
    }
  }

  return null;
}

function normalizedText(
  value: unknown,
  fallback: string,
  options: {
    field: string;
    minLength: number;
    maxLength: number;
    scrubNarrative?: boolean;
    warnings: string[];
  },
) {
  const rawCandidate =
    typeof value === "string"
      ? truncate(value.trim(), options.maxLength)
      : "";
  const candidate = options.scrubNarrative
    ? truncate(scrubAdapterNarrative(rawCandidate), options.maxLength)
    : rawCandidate;

  if (candidate.length >= options.minLength) {
    return candidate;
  }

  options.warnings.push(`${options.field} defaulted during onboarding draft normalization.`);
  return truncate(fallback, options.maxLength);
}

function normalizedCurrency(
  value: unknown,
  fallback: number,
  options: {
    field: string;
    min: number;
    max: number;
    warnings: string[];
  },
) {
  const candidate = parseNumber(value);

  if (candidate !== null && candidate >= options.min && candidate <= options.max) {
    return Math.round(candidate * 100) / 100;
  }

  options.warnings.push(`${options.field} defaulted during onboarding draft normalization.`);
  return Math.round(fallback * 100) / 100;
}

function normalizedAutonomy(
  value: unknown,
  warnings: string[],
): FounderDraftInput["autonomy"] {
  if (typeof value === "string" && autonomyLevels.includes(value as FounderDraftInput["autonomy"])) {
    return value as FounderDraftInput["autonomy"];
  }

  warnings.push("Founder autonomy defaulted during onboarding draft normalization.");
  return "high";
}

function normalizeFounderModel(
  value: unknown,
  allowedModels: string[],
  defaultModel: string,
  warnings: string[],
) {
  const candidate =
    typeof value === "string"
      ? truncate(value.trim(), 80)
      : "";

  if (allowedModels.length === 0) {
    if (candidate.length >= 2) {
      return candidate;
    }

    warnings.push("Founder model needs review before squad creation.");
    return "";
  }

  if (allowedModels.includes(candidate)) {
    return candidate;
  }

  warnings.push("Founder model defaulted to a supported adapter model.");
  return defaultModel || allowedModels[0] || "";
}

function toTitleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase())
    .join(" ");
}

function inferDepartmentFromTitle(title: string) {
  const normalized = title.toLowerCase();

  if (/(engineer|developer|frontend|backend|full stack|platform|devops|infrastructure)/.test(normalized)) {
    return "Engineering";
  }

  if (/(marketing|growth|brand|content|seo|social)/.test(normalized)) {
    return "Marketing";
  }

  if (/(design|product design|ux|ui|creative)/.test(normalized)) {
    return "Design";
  }

  if (/(research|analyst|data|insight)/.test(normalized)) {
    return "Research";
  }

  if (/(sales|revenue|account)/.test(normalized)) {
    return "Sales";
  }

  if (/(product|pm)/.test(normalized)) {
    return "Product";
  }

  return "Operations";
}

function looksTopLevelRole(title: string) {
  return /\b(ceo|founder|chief|president)\b/i.test(title);
}

function buildFallbackRoleTitle(prompt: string) {
  const cleaned = prompt.replace(/[^a-z0-9/\- ]/gi, " ").trim();
  const compact = cleaned.split(/\s+/).slice(0, 4).join(" ");

  return truncate(toTitleCase(compact || "New Role"), 80);
}

function buildFallbackRoleName(title: string) {
  return truncate(title, 80);
}

function buildFallbackMission(companyName: string, tagline: string) {
  return `${companyName} exists to ${tagline.toLowerCase()} while operating with clear reporting lines, budget discipline, and milestone-based execution.`;
}

function normalizeCompanyDraft(
  rawCompany: unknown,
  warnings: string[],
): CreateCompanyInput {
  const candidate = isRecord(rawCompany) ? rawCompany : {};
  const name = normalizedText(candidate.name, "New Company", {
    field: "Company name",
    minLength: 2,
    maxLength: 80,
    warnings,
  });
  const tagline = normalizedText(candidate.tagline, "Run an AI-native operating company.", {
    field: "Company tagline",
    minLength: 2,
    maxLength: 160,
    scrubNarrative: true,
    warnings,
  });
  const mission = normalizedText(candidate.mission, buildFallbackMission(name, tagline), {
    field: "Company mission",
    minLength: 20,
    maxLength: 1_200,
    scrubNarrative: true,
    warnings,
  });
  const governanceCandidate =
    typeof candidate.governanceMode === "string" ? candidate.governanceMode : "";
  const governanceMode = normalizeGovernanceMode(governanceCandidate);

  if (!governanceCandidate.trim()) {
    warnings.push("Governance mode defaulted during onboarding draft normalization.");
  }
  const monthlyBudgetUsd = normalizedCurrency(candidate.monthlyBudgetUsd, 10_000, {
    field: "Monthly budget",
    min: 1,
    max: 10_000_000,
    warnings,
  });

  return {
    name,
    tagline,
    mission,
    governanceMode,
    monthlyBudgetUsd,
  };
}

function normalizeFounderDraft(
  rawFounder: unknown,
  adapterKind: AdapterKind,
  allowedModels: string[],
  defaultModel: string,
  company: CreateCompanyInput,
  warnings: string[],
): FounderDraftInput {
  const candidate = isRecord(rawFounder) ? rawFounder : {};
  const defaults = adapterDefaults[adapterKind];
  const defaultFounderBudget = Math.max(
    1_500,
    Math.min(company.monthlyBudgetUsd * 0.18, 250_000),
  );
  const founderBudget = normalizedCurrency(
    candidate.budgetMonthlyUsd,
    defaultFounderBudget,
    {
      field: "Founder monthly budget",
      min: 1,
      max: 500_000,
      warnings,
    },
  );

  return {
    name: normalizedText(candidate.name, defaults.founderName, {
      field: "Founder name",
      minLength: 2,
      maxLength: 80,
      warnings,
    }),
    title: normalizedText(candidate.title, "CEO", {
      field: "Founder title",
      minLength: 2,
      maxLength: 80,
      warnings,
    }),
    department: normalizedText(candidate.department, "Executive", {
      field: "Founder department",
      minLength: 2,
      maxLength: 80,
      warnings,
    }),
    roleSummary: normalizedText(
      candidate.roleSummary,
      `Own company strategy, budget decisions, role design, and milestone approvals across ${company.name}.`,
      {
        field: "Founder role summary",
        minLength: 10,
        maxLength: 400,
        scrubNarrative: true,
        warnings,
      },
    ),
    budgetMonthlyUsd: founderBudget,
    autonomy: normalizedAutonomy(candidate.autonomy, warnings),
    model: normalizeFounderModel(candidate.model, allowedModels, defaultModel, warnings),
  };
}

function normalizeGoalDraft(
  rawGoal: unknown,
  company: CompanyProfile,
  warnings: string[],
): CreateGoalInput {
  const candidate = isRecord(rawGoal) ? rawGoal : {};
  const title = normalizedText(candidate.title, "New Objective", {
    field: "Goal title",
    minLength: 6,
    maxLength: 120,
    warnings,
  });
  const description = normalizedText(
    candidate.description,
    `Drive ${title.toLowerCase()} with a coordinated squad plan, clear owners, and measurable progress inside ${company.name}.`,
    {
      field: "Goal description",
      minLength: 20,
      maxLength: 1_200,
      scrubNarrative: true,
      warnings,
    },
  );
  const targetMetric = normalizedText(
    candidate.targetMetric,
    "Meaningful movement in the primary business KPI",
    {
      field: "Target metric",
      minLength: 5,
      maxLength: 120,
      warnings,
    },
  );
  const defaultBudgetCap = Math.max(
    1_000,
    Math.min(company.monthlyBudgetUsd * 1.5, 1_000_000),
  );
  const budgetCapUsd = normalizedCurrency(candidate.budgetCapUsd, defaultBudgetCap, {
    field: "Goal budget cap",
    min: 1,
    max: 1_000_000,
    warnings,
  });

  return {
    title,
    description,
    targetMetric,
    budgetCapUsd,
  };
}

function normalizeReportsToId(
  value: unknown,
  fallbackManagerId: string | null,
  title: string,
  managerIds: Set<string>,
  warnings: string[],
) {
  const candidate =
    typeof value === "string"
      ? value.trim()
      : value === null
        ? null
        : "";

  if (candidate === null) {
    if (fallbackManagerId && !looksTopLevelRole(title)) {
      warnings.push("Reporting line defaulted during role draft normalization.");
      return fallbackManagerId;
    }

    return null;
  }

  if (candidate.length === 0) {
    if (fallbackManagerId && !looksTopLevelRole(title)) {
      warnings.push("Reporting line defaulted during role draft normalization.");
      return fallbackManagerId;
    }

    return null;
  }

  if (managerIds.has(candidate)) {
    return candidate;
  }

  if (fallbackManagerId) {
    warnings.push("Reporting line defaulted during role draft normalization.");
    return fallbackManagerId;
  }

  warnings.push("Reporting line needs review before saving the role.");
  return null;
}

function normalizeAgentRoleDraft(
  rawRole: unknown,
  input: CreateAgentDraftInput,
  company: CompanyProfile,
  agents: OrgAgent[],
  allowedModels: string[],
  defaultModel: string,
  warnings: string[],
): AgentRoleDraftInput {
  const candidate = isRecord(rawRole) ? rawRole : {};
  const title = normalizedText(candidate.title, buildFallbackRoleTitle(input.prompt), {
    field: "Role title",
    minLength: 2,
    maxLength: 80,
    warnings,
  });
  const defaultBudget = Math.max(1_200, Math.min(company.monthlyBudgetUsd * 0.08, 120_000));
  const managerCandidates = agents.filter((agent) => !agent.reportsToId);
  const defaultManagerId = managerCandidates[0]?.id ?? agents[0]?.id ?? null;

  return {
    name: normalizedText(candidate.name, buildFallbackRoleName(title), {
      field: "Role name",
      minLength: 2,
      maxLength: 80,
      warnings,
    }),
    title,
    department: normalizedText(candidate.department, inferDepartmentFromTitle(title), {
      field: "Role department",
      minLength: 2,
      maxLength: 80,
      warnings,
    }),
    roleSummary: normalizedText(
      candidate.roleSummary,
      `Own ${title.toLowerCase()} execution inside ${company.name}, drive measurable outcomes, and raise milestones or blockers when cross-functional decisions are required.`,
      {
        field: "Role summary",
        minLength: 10,
        maxLength: 400,
        scrubNarrative: true,
        warnings,
      },
    ),
    reportsToId: normalizeReportsToId(
      candidate.reportsToId,
      defaultManagerId,
      title,
      new Set(agents.map((agent) => agent.id)),
      warnings,
    ),
    adapterKind: input.adapterKind,
    budgetMonthlyUsd: normalizedCurrency(candidate.budgetMonthlyUsd, defaultBudget, {
      field: "Role monthly budget",
      min: 1,
      max: 500_000,
      warnings,
    }),
    autonomy: normalizedAutonomy(candidate.autonomy, warnings),
    model: normalizeFounderModel(candidate.model, allowedModels, defaultModel, warnings),
  };
}

function buildSystemPrompt() {
  return [
    "You are Squadron AI's company setup strategist.",
    "Your task is to turn a short onboarding conversation into a concrete operating-company draft.",
    "Infer concise but specific values for company name, tagline, mission, governance mode, monthly budget, and one founding CEO or founder role.",
    `Governance mode must be one of: ${governanceModes.join(", ")}.`,
    "The founder role must be a top-level executive.",
    "Do not mention tools, vendors, runtimes, model providers, or adapters in the tagline, mission, assistant summary, or founder role summary.",
    "If you include assistantSummary, make it one short sentence.",
    "Return strict JSON only. Do not include markdown, prose, or code fences.",
  ].join("\n");
}

function buildRoleSystemPrompt() {
  return [
    "You are Squadron AI's role design strategist.",
    "Your task is to turn a short role request into a concrete agent role for an existing squad.",
    "Infer concise but specific values for name, title, department, role summary, reporting line, monthly budget, autonomy, and model.",
    "Choose a reporting line from the provided existing role ids when the role should report to someone.",
    "Do not mention tools, vendors, runtimes, model providers, or adapters in the role summary or assistant summary.",
    "If you include assistantSummary, make it one short sentence.",
    "Return strict JSON only. Do not include markdown, prose, or code fences.",
  ].join("\n");
}

function buildGoalSystemPrompt() {
  return [
    "You are Squadron AI's objective planning strategist.",
    "Your task is to turn a short business objective into a concrete squad goal draft.",
    "Infer concise but specific values for goal title, description, target metric, and budget cap.",
    "Only ask questions when missing information would materially change the plan or budget.",
    "Do not mention tools, vendors, runtimes, model providers, or adapters in the goal draft or assistant summary.",
    "If you include assistantSummary, make it one short sentence.",
    "Return strict JSON only. Do not include markdown, prose, or code fences.",
  ].join("\n");
}

function formatTranscript(transcript: OnboardingChatMessage[]) {
  return transcript
    .map((message) => `${message.role.toUpperCase()}: ${message.content.trim()}`)
    .join("\n\n");
}

function buildPrompt(
  input: CreateCompanyDraftInput,
  allowedModels: string[],
  defaultModel: string,
) {
  return [
    "Create a structured operating-company draft from this onboarding conversation.",
    "Respect the user's intent, but make practical assumptions where details are missing.",
    "Budgets should be realistic and proportional, not placeholders like 1 or 999999.",
    "The founder should have a concrete title, department, role summary, autonomy level, model, and monthly budget.",
    "Keep all narrative fields business-facing and runtime-agnostic.",
    `Governance options:\n${governanceModes
      .map((mode) => `- ${mode}: ${governanceModeLabels[mode]} — ${governanceModeDescriptions[mode]}`)
      .join("\n")}`,
    allowedModels.length > 0
      ? `Founder model must be one of: ${allowedModels.join(", ")}.`
      : "If a model is unclear, leave the founder model empty.",
    defaultModel ? `Prefer ${defaultModel} unless another supported model is clearly warranted.` : null,
    "Conversation:",
    formatTranscript(input.transcript),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function formatOrgContext(agents: OrgAgent[]) {
  if (agents.length === 0) {
    return "No existing roles. The draft may create a top-level role.";
  }

  return agents
    .map(
      (agent) =>
        `- ${agent.id} | ${agent.title} | ${agent.name} | ${agent.department} | reportsTo=${agent.reportsToId ?? "null"}`,
    )
    .join("\n");
}

function buildRolePrompt(
  company: CompanyProfile,
  agents: OrgAgent[],
  input: CreateAgentDraftInput,
  allowedModels: string[],
  defaultModel: string,
) {
  return [
    "Create a structured agent role draft for this squad.",
    "Respect the user request, but make practical operating assumptions where details are missing.",
    "Keep the role summary business-facing and concise.",
    "Prefer linking the role into the existing reporting structure instead of leaving it top-level.",
    allowedModels.length > 0
      ? `Role model must be one of: ${allowedModels.join(", ")}.`
      : "If a model is unclear, leave the role model empty.",
    defaultModel ? `Prefer ${defaultModel} unless another supported model is clearly warranted.` : null,
    `Company:\n- ${company.name}\n- ${company.tagline}\n- ${company.mission}\n- Governance: ${governanceModeLabels[company.governanceMode]}\n- Monthly budget: ${company.monthlyBudgetUsd}`,
    `Existing roles:\n${formatOrgContext(agents)}`,
    `Role request:\n${input.prompt.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildGoalPrompt(
  company: CompanyProfile,
  agents: OrgAgent[],
  input: CreateGoalDraftInput,
  allowedModels: string[],
  defaultModel: string,
) {
  return [
    "Create a structured squad goal draft from this user objective.",
    "Respect the user's intent, but make practical planning assumptions where details are missing.",
    "The output should be ready for the squad to break into workstreams and iterate against.",
    "Budgets should be realistic relative to the squad budget, not placeholders.",
    "Keep all narrative fields business-facing and concise.",
    allowedModels.length > 0
      ? `If you mention a preferred planning model internally, it must be one of: ${allowedModels.join(", ")}.`
      : null,
    defaultModel ? `You may assume ${defaultModel} is available, but do not mention it in the output.` : null,
    `Company:\n- ${company.name}\n- ${company.tagline}\n- ${company.mission}\n- Governance: ${governanceModeLabels[company.governanceMode]}\n- Monthly budget: ${company.monthlyBudgetUsd}`,
    `Current roles:\n${formatOrgContext(agents)}`,
    `Objective:\n${input.prompt.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function parseQuestions(rawPayload: Record<string, unknown>) {
  const candidate = rawPayload.questions;

  if (!Array.isArray(candidate)) {
    return [];
  }

  return candidate
    .map((value) => (typeof value === "string" ? truncate(scrubAdapterNarrative(value.trim()), 240) : ""))
    .filter((value) => value.length >= 5)
    .slice(0, 5);
}

function buildGoalIssuePreview(goal: CreateGoalInput, agents: OrgAgent[]): GoalIssueDraft[] {
  const syntheticGoal = {
    id: "draft-goal",
    title: goal.title,
    description: goal.description,
    targetMetric: goal.targetMetric,
    status: "draft" as const,
    budgetCapUsd: goal.budgetCapUsd,
    spentUsd: 0,
    createdAt: new Date().toISOString(),
    approvedAt: null,
  };

  return generateGoalIssues(syntheticGoal, agents).map((issue) => ({
    title: issue.title,
    summary: issue.summary,
    lane: issue.lane,
    priority: issue.priority,
    assigneeAgentId: issue.assigneeAgentId,
    estimateHours: issue.estimateHours,
    blockedByCount: issue.blockedByIds.length,
    milestone: issue.milestone,
  }));
}

function validateCommitModel(adapterKind: AdapterKind, model: string) {
  const adapter = getAdapterByKind(adapterKind);
  const allowedModels = adapter?.models ?? [];
  const trimmedModel = model.trim();

  if (allowedModels.length > 0) {
    if (!allowedModels.includes(trimmedModel)) {
      throw new OnboardingError(422, `Select a supported ${adapter?.label ?? "adapter"} model.`);
    }

    return trimmedModel;
  }

  if (trimmedModel.length < 2) {
    throw new OnboardingError(422, "Enter a model before creating the squad.");
  }

  return trimmedModel;
}

function parseAssistantSummary(rawPayload: Record<string, unknown>) {
  const rawSummary =
    typeof rawPayload.assistantSummary === "string" && rawPayload.assistantSummary.trim()
      ? rawPayload.assistantSummary.trim()
      : typeof rawPayload.summary === "string" && rawPayload.summary.trim()
        ? rawPayload.summary.trim()
        : null;

  if (!rawSummary) {
    return null;
  }

  const firstLine = rawSummary.split(/\n+/)[0]?.trim() ?? "";
  const firstSentence =
    firstLine.match(/^[^.!?]+[.!?]?/)?.[0]?.trim() ?? firstLine;
  const sanitized = scrubAdapterNarrative(firstSentence)
    .replace(/\boperating-company draft\b/gi, "draft")
    .replace(/\bfounder-led company draft\b/gi, "draft")
    .replace(/\s{2,}/g, " ")
    .trim();

  return sanitized ? truncate(sanitized, 140) : null;
}

function extractAdapterErrorMessage(stdout: string, stderr: string) {
  const cleanedOutput = stripAnsi([stderr, stdout].filter(Boolean).join("\n")).trim();

  if (!cleanedOutput) {
    return null;
  }

  const parsed = parseJsonLoose(cleanedOutput);

  if (isRecord(parsed)) {
    if (isRecord(parsed.error) && typeof parsed.error.message === "string") {
      return truncate(parsed.error.message.trim(), 1_000);
    }

    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return truncate(parsed.message.trim(), 1_000);
    }
  }

  const errorLine = cleanedOutput
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("ERROR:"));

  if (errorLine) {
    const parsedLine = parseJsonLoose(errorLine.replace(/^ERROR:\s*/, ""));

    if (isRecord(parsedLine) && isRecord(parsedLine.error) && typeof parsedLine.error.message === "string") {
      return truncate(parsedLine.error.message.trim(), 1_000);
    }

    return truncate(errorLine.replace(/^ERROR:\s*/, "").trim(), 1_000);
  }

  const fallbackLines = cleanedOutput
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-4)
    .join("\n");

  return truncate(fallbackLines, 1_000);
}

export class OnboardingError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "OnboardingError";
    this.status = status;
  }
}

export async function generateCompanyDraft(
  payload: CreateCompanyDraftInput,
): Promise<DraftGenerationResult<CompanyOnboardingDraft>> {
  const input = createCompanyDraftInputSchema.parse(payload);
  const adapter = getAdapterByKind(input.adapterKind);

  if (!adapter) {
    throw new OnboardingError(404, "Selected adapter is not registered.");
  }

  const discovery = await adapter.discover();

  if (discovery.status !== "ready") {
    throw new OnboardingError(
      409,
      `${discovery.label} is not ready for onboarding. ${discovery.notes}`,
    );
  }

  const result = await adapter.invokePrompt({
    prompt: buildPrompt(input, adapter.models, adapter.defaultModel),
    model: adapter.defaultModel || undefined,
    systemPrompt: buildSystemPrompt(),
    workingDirectory: workspaceRoot,
    jsonSchema: onboardingOutputJsonSchema,
  });

  if (result.exitCode !== 0) {
    const details = extractAdapterErrorMessage(result.stdout, result.stderr);
    throw new OnboardingError(
      502,
      details || `${discovery.label} failed while generating the onboarding draft.`,
    );
  }

  const combinedOutput = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const parsedRoot = parseJsonLoose(combinedOutput);
  const payloadRecord = findDraftPayload(parsedRoot);

  if (!payloadRecord) {
    throw new OnboardingError(
      422,
      `Unable to parse a structured onboarding draft from ${discovery.label}.`,
    );
  }

  const warnings: string[] = [];
  const company = normalizeCompanyDraft(payloadRecord.company, warnings);
  const founder = normalizeFounderDraft(
    payloadRecord.founder,
    input.adapterKind,
    adapter.models,
    adapter.defaultModel,
    company,
    warnings,
  );
  const assistantSummary =
    parseAssistantSummary(payloadRecord) ??
    `Draft ready for ${company.name}.`;

  return {
    draft: companyOnboardingDraftSchema.parse({
      adapterKind: input.adapterKind,
      company,
      founder,
      assistantSummary,
      warnings: [...new Set(warnings)],
    }),
    usage: {
      model: result.model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      estimatedCostUsd: result.estimatedCostUsd,
    },
  };
}

export async function generateAgentDraft(
  company: CompanyProfile,
  agents: OrgAgent[],
  payload: CreateAgentDraftInput,
): Promise<DraftGenerationResult<AgentRoleDraft>> {
  const input = createAgentDraftInputSchema.parse(payload);
  const adapter = getAdapterByKind(input.adapterKind);

  if (!adapter) {
    throw new OnboardingError(404, "Selected adapter is not registered.");
  }

  const discovery = await adapter.discover();

  if (discovery.status !== "ready") {
    throw new OnboardingError(
      409,
      `${discovery.label} is not ready for role drafting. ${discovery.notes}`,
    );
  }

  const result = await adapter.invokePrompt({
    prompt: buildRolePrompt(company, agents, input, adapter.models, adapter.defaultModel),
    model: adapter.defaultModel || undefined,
    systemPrompt: buildRoleSystemPrompt(),
    workingDirectory: workspaceRoot,
    jsonSchema: agentRoleOutputJsonSchema,
  });

  if (result.exitCode !== 0) {
    const details = extractAdapterErrorMessage(result.stdout, result.stderr);
    throw new OnboardingError(
      502,
      details || `${discovery.label} failed while generating the role draft.`,
    );
  }

  const combinedOutput = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const parsedRoot = parseJsonLoose(combinedOutput);
  const payloadRecord = findDraftPayload(parsedRoot);

  if (!payloadRecord) {
    throw new OnboardingError(
      422,
      `Unable to parse a structured role draft from ${discovery.label}.`,
    );
  }

  const warnings: string[] = [];
  const role = normalizeAgentRoleDraft(
    payloadRecord.role,
    input,
    company,
    agents,
    adapter.models,
    adapter.defaultModel,
    warnings,
  );
  const assistantSummary =
    parseAssistantSummary(payloadRecord) ??
    `Draft ready for ${role.title}.`;

  return {
    draft: agentRoleDraftSchema.parse({
      role,
      assistantSummary,
      warnings: [...new Set(warnings)],
    }),
    usage: {
      model: result.model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      estimatedCostUsd: result.estimatedCostUsd,
    },
  };
}

export async function generateGoalDraft(
  company: CompanyProfile,
  agents: OrgAgent[],
  payload: CreateGoalDraftInput,
): Promise<DraftGenerationResult<GoalPlanDraft>> {
  const input = createGoalDraftInputSchema.parse(payload);
  const adapter = getAdapterByKind(input.adapterKind);

  if (!adapter) {
    throw new OnboardingError(404, "Selected adapter is not registered.");
  }

  const discovery = await adapter.discover();

  if (discovery.status !== "ready") {
    throw new OnboardingError(
      409,
      `${discovery.label} is not ready for objective planning. ${discovery.notes}`,
    );
  }

  const result = await adapter.invokePrompt({
    prompt: buildGoalPrompt(company, agents, input, adapter.models, adapter.defaultModel),
    model: adapter.defaultModel || undefined,
    systemPrompt: buildGoalSystemPrompt(),
    workingDirectory: workspaceRoot,
    jsonSchema: goalDraftOutputJsonSchema,
  });

  if (result.exitCode !== 0) {
    const details = extractAdapterErrorMessage(result.stdout, result.stderr);
    throw new OnboardingError(
      502,
      details || `${discovery.label} failed while generating the goal draft.`,
    );
  }

  const combinedOutput = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const parsedRoot = parseJsonLoose(combinedOutput);
  const payloadRecord = findDraftPayload(parsedRoot);

  if (!payloadRecord) {
    throw new OnboardingError(
      422,
      `Unable to parse a structured goal draft from ${discovery.label}.`,
    );
  }

  const warnings: string[] = [];
  const goal = normalizeGoalDraft(payloadRecord.goal, company, warnings);
  const questions = parseQuestions(payloadRecord);
  const assistantSummary =
    parseAssistantSummary(payloadRecord) ??
    `Plan ready for ${goal.title}.`;

  return {
    draft: goalPlanDraftSchema.parse({
      goal,
      assistantSummary,
      warnings: [...new Set(warnings)],
      questions,
      issuePreview: buildGoalIssuePreview(goal, agents),
    }),
    usage: {
      model: result.model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      totalTokens: result.totalTokens,
      estimatedCostUsd: result.estimatedCostUsd,
    },
  };
}

export function parseOnboardingCommitInput(payload: unknown): CommitCompanyOnboardingInput {
  const parsed = commitCompanyOnboardingInputSchema.parse(payload);

  return {
    ...parsed,
    founder: {
      ...parsed.founder,
      model: validateCommitModel(parsed.adapterKind, parsed.founder.model),
    },
  };
}

export function listSupportedOnboardingAdapters() {
  return adapterKinds;
}
