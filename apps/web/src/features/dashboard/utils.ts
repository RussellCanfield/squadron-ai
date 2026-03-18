import { lanes, type BoardIssue, type CompanyGoal, type KanbanLane, type OrgAgent } from "@squadron/shared";

export function issueStatusClasses(lane: KanbanLane) {
  return {
    backlog: "border-slate-500/40 bg-slate-500/10 text-slate-200",
    planned: "border-sky-500/40 bg-sky-500/10 text-sky-100",
    in_progress: "border-amber-400/40 bg-amber-400/10 text-amber-50",
    review: "border-violet-400/40 bg-violet-400/10 text-violet-50",
    blocked: "border-rose-500/40 bg-rose-500/10 text-rose-100",
    done: "border-emerald-500/40 bg-emerald-500/10 text-emerald-50",
  }[lane];
}

export function goalStatusClasses(status: CompanyGoal["status"]) {
  return issueStatusClasses(
    status === "draft" ? "planned" : status === "completed" ? "done" : "in_progress",
  );
}

export function agentStatusClasses(status: OrgAgent["status"]) {
  return {
    idle: "border-slate-500/30 bg-slate-500/10 text-slate-200",
    planning: "border-sky-500/30 bg-sky-500/10 text-sky-100",
    working: "border-amber-400/30 bg-amber-400/10 text-amber-50",
    blocked: "border-rose-500/30 bg-rose-500/10 text-rose-100",
  }[status];
}

export function buildOrgLevels(agents: OrgAgent[]) {
  const children = new Map<string | null, OrgAgent[]>();

  for (const agent of agents) {
    const key = agent.reportsToId ?? null;
    const branch = children.get(key) ?? [];
    branch.push(agent);
    children.set(key, branch);
  }

  const roots = [...(children.get(null) ?? [])];
  const levels: OrgAgent[][] = [];
  const visited = new Set<string>();
  let current = roots;

  while (current.length > 0) {
    levels.push(current);
    current.forEach((agent) => visited.add(agent.id));
    current = current.flatMap((agent) => children.get(agent.id) ?? []);
  }

  const strays = agents.filter((agent) => !visited.has(agent.id));
  if (strays.length > 0) {
    levels.push(strays);
  }

  return levels;
}

function laneWeight(lane: KanbanLane) {
  return {
    in_progress: 0,
    review: 1,
    blocked: 2,
    planned: 3,
    backlog: 4,
    done: 5,
  }[lane];
}

function priorityWeight(priority: BoardIssue["priority"]) {
  return {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  }[priority];
}

export function sortIssuesByUrgency(issues: BoardIssue[]) {
  return [...issues].sort((left, right) => {
    const laneDelta = laneWeight(left.lane) - laneWeight(right.lane);
    if (laneDelta !== 0) {
      return laneDelta;
    }

    const priorityDelta = priorityWeight(left.priority) - priorityWeight(right.priority);
    if (priorityDelta !== 0) {
      return priorityDelta;
    }

    return left.title.localeCompare(right.title);
  });
}

function normalizeMovedIssueProgress(issue: BoardIssue, nextLane: KanbanLane) {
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

export function moveBoardIssue(
  issues: BoardIssue[],
  issueId: string,
  nextLane: KanbanLane,
  nextPosition: number,
) {
  const movingIssue = issues.find((issue) => issue.id === issueId);

  if (!movingIssue) {
    return issues;
  }

  const laneMap = new Map<KanbanLane, BoardIssue[]>(lanes.map((lane) => [lane, []]));

  for (const issue of issues) {
    if (issue.id === issueId) {
      continue;
    }

    laneMap.get(issue.lane)?.push(issue);
  }

  const movedIssue: BoardIssue = {
    ...movingIssue,
    lane: nextLane,
    progress: normalizeMovedIssueProgress(movingIssue, nextLane),
  };
  const targetLaneIssues = laneMap.get(nextLane) ?? [];
  const clampedPosition = Math.max(0, Math.min(nextPosition, targetLaneIssues.length));
  targetLaneIssues.splice(clampedPosition, 0, movedIssue);

  return lanes.flatMap((lane) => laneMap.get(lane) ?? []);
}
