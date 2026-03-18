import type { BoardIssue, CompanyGoal, OrgAgent } from "@squadron/shared";

type IssueSeed = Omit<BoardIssue, "id" | "goalId"> & { sortOrder: number };

function findAgent(
  agents: OrgAgent[],
  matcher: (agent: OrgAgent) => boolean,
): OrgAgent | undefined {
  return agents.find(matcher);
}

function primaryText(agent: OrgAgent) {
  return `${agent.title} ${agent.department}`.toLowerCase();
}

function summaryText(agent: OrgAgent) {
  return agent.roleSummary.toLowerCase();
}

function matchAny(text: string, keywords: string[]) {
  return keywords.some((keyword) => text.includes(keyword));
}

function isExecutive(agent: OrgAgent) {
  return /\b(ceo|founder|chief|president|executive)\b/i.test(
    `${agent.title} ${agent.department}`,
  );
}

function findByKeywords(
  agents: OrgAgent[],
  keywords: string[],
  options?: { preferSpecialist?: boolean },
): OrgAgent | undefined {
  const preferSpecialist = options?.preferSpecialist ?? false;

  return (
    (preferSpecialist
      ? agents.find((agent) => !isExecutive(agent) && matchAny(primaryText(agent), keywords))
      : undefined) ??
    agents.find((agent) => matchAny(primaryText(agent), keywords)) ??
    (preferSpecialist
      ? agents.find((agent) => !isExecutive(agent) && matchAny(summaryText(agent), keywords))
      : undefined) ??
    agents.find((agent) => matchAny(summaryText(agent), keywords))
  );
}

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

export function generateGoalIssues(
  goal: CompanyGoal,
  agents: OrgAgent[],
): Array<BoardIssue & { sortOrder: number }> {
  const lead =
    findByKeywords(agents, ["ceo", "founder", "chief", "president"]) ??
    agents[0];
  const deliveryLead =
    findByKeywords(agents, ["cto", "engineering", "product", "operations"], {
      preferSpecialist: true,
    }) ??
    lead;
  const researcher =
    findByKeywords(agents, ["research", "strategy", "analyst"], {
      preferSpecialist: true,
    }) ??
    deliveryLead;
  const builder =
    findByKeywords(agents, ["engineer", "developer", "implementation"], {
      preferSpecialist: true,
    }) ??
    deliveryLead;
  const experience =
    findByKeywords(agents, ["design", "ux", "creative", "product"], {
      preferSpecialist: true,
    }) ??
    builder;
  const growth =
    findByKeywords(agents, ["marketing", "growth", "sales", "customer"], {
      preferSpecialist: true,
    }) ??
    lead;
  const measurement =
    findByKeywords(agents, ["data", "analytics", "research"], {
      preferSpecialist: true,
    }) ??
    lead;

  const seeds: IssueSeed[] = [
    {
      title: "Objective memo and success criteria",
      summary: `Translate "${goal.title}" into a squad-wide execution memo, clear success criteria, and decision guardrails tied to ${goal.targetMetric}.`,
      lane: "planned",
      priority: "critical",
      assigneeAgentId: lead?.id ?? null,
      estimateHours: 5,
      spentUsd: 0,
      progress: 15,
      blockedByIds: [],
      milestone: true,
      sortOrder: 1,
    },
    {
      title: "Research, constraints, and opportunity map",
      summary: `Clarify the key assumptions, user needs, constraints, and opportunity wedge behind ${goal.title}.`,
      lane: "planned",
      priority: "high",
      assigneeAgentId: researcher?.id ?? null,
      estimateHours: 7,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: false,
      sortOrder: 2,
    },
    {
      title: "Execution plan and operating cadence",
      summary: `Turn ${goal.title} into an ordered execution plan with resourcing, reporting, and operating checkpoints.`,
      lane: "planned",
      priority: "critical",
      assigneeAgentId: deliveryLead?.id ?? null,
      estimateHours: 8,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: true,
      sortOrder: 3,
    },
    {
      title: `Core delivery for ${goal.title}`,
      summary: `Execute the primary implementation work needed to move ${goal.targetMetric} in a measurable way.`,
      lane: "backlog",
      priority: "critical",
      assigneeAgentId: builder?.id ?? null,
      estimateHours: 18,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: false,
      sortOrder: 4,
    },
    {
      title: "Experience and positioning layer",
      summary: `Shape the user-facing experience, narrative, and quality bar required for ${goal.title}.`,
      lane: "backlog",
      priority: "high",
      assigneeAgentId: experience?.id ?? null,
      estimateHours: 16,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: false,
      sortOrder: 5,
    },
    {
      title: "Go-to-market and adoption loop",
      summary: `Package the rollout, distribution, and adoption plan needed to create visible movement in ${goal.targetMetric}.`,
      lane: "backlog",
      priority: "medium",
      assigneeAgentId: growth?.id ?? null,
      estimateHours: 9,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: false,
      sortOrder: 6,
    },
    {
      title: "Measurement and iteration loop",
      summary: `Define how the squad will measure results, learn from the output, and iterate against ${goal.targetMetric}.`,
      lane: "backlog",
      priority: "high",
      assigneeAgentId: measurement?.id ?? null,
      estimateHours: 8,
      spentUsd: 0,
      progress: 0,
      blockedByIds: [],
      milestone: true,
      sortOrder: 7,
    },
  ];

  const issueIds: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ] = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ];

  seeds[2]!.blockedByIds = [issueIds[0], issueIds[1]];
  seeds[3]!.blockedByIds = [issueIds[2]];
  seeds[4]!.blockedByIds = [issueIds[1], issueIds[2]];
  seeds[5]!.blockedByIds = [issueIds[0], issueIds[4]];
  seeds[6]!.blockedByIds = [issueIds[0], issueIds[2], issueIds[3]];

  return seeds.map((seed, index) => ({
    id: issueIds[index]!,
    goalId: goal.id,
    title: seed.title,
    summary: seed.summary,
    lane: seed.lane,
    priority: seed.priority,
    assigneeAgentId: seed.assigneeAgentId,
    estimateHours: roundCurrency(seed.estimateHours),
    spentUsd: roundCurrency(seed.spentUsd),
    progress: seed.progress,
    blockedByIds: seed.blockedByIds,
    milestone: seed.milestone,
    sortOrder: seed.sortOrder,
  }));
}
