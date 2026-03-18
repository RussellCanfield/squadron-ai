import { useEffect, useState } from "react";
import type {
  AgentTrafficSnapshot,
  BoardIssue,
  InboxItem,
  IssueActivityItem,
  OrgAgent,
} from "@squadron/shared";
import { Activity, Bot, Gauge, Layers3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { EmptyState, PageHeader, ProgressBar, StatTile } from "../dashboard-shared";
import { agentStatusClasses, issueStatusClasses } from "../utils";

function laneLabel(value: BoardIssue["lane"]) {
  return value.replace("_", " ");
}

function activityLabel(kind: IssueActivityItem["kind"]) {
  return {
    status: "Status",
    assignment: "Assignment",
    review: "Review",
    delivery: "Delivery",
    note: "Note",
  }[kind];
}

function issueRank(issue: BoardIssue) {
  return {
    in_progress: 0,
    review: 1,
    planned: 2,
    backlog: 3,
    blocked: 4,
    done: 5,
  }[issue.lane];
}

function issueStatusHint(issue: BoardIssue, dependencies: BoardIssue[]) {
  if (issue.lane === "in_progress" || issue.lane === "review") {
    return "Waiting on the next cycle to continue this workstream.";
  }

  if (issue.lane === "blocked") {
    if (dependencies.length > 0) {
      return `Blocked by ${dependencies.map((dependency) => dependency.title).join(", ")}.`;
    }

    return "Blocked until upstream work clears.";
  }

  if (issue.lane === "planned" || issue.lane === "backlog") {
    return "Queued behind earlier work or unresolved dependencies.";
  }

  return "This workstream is complete.";
}

export function AgentsView(props: {
  agents: OrgAgent[];
  companyId: string;
  inbox: InboxItem[];
  issues: BoardIssue[];
  onSelectIssue: (issueId: string) => void;
  selectedAgentId: string | null;
  selectedIssueId: string | null;
  traffic: AgentTrafficSnapshot[];
  onSelectAgent: (agentId: string) => void;
}) {
  const [activityState, setActivityState] = useState<{
    error: string | null;
    issueId: string | null;
    items: IssueActivityItem[];
  }>({
    error: null,
    issueId: null,
    items: [],
  });
  const selectedAgent =
    props.agents.find((agent) => agent.id === props.selectedAgentId) ?? props.agents[0] ?? null;
  const assignedIssues = selectedAgent
    ? props.issues
        .filter((issue) => issue.assigneeAgentId === selectedAgent.id)
        .sort((left, right) => issueRank(left) - issueRank(right))
    : [];
  const openIssues = assignedIssues.filter((issue) => issue.lane !== "done");
  const selectedIssue =
    openIssues.find((issue) => issue.id === props.selectedIssueId) ?? null;
  const selectedTraffic = selectedAgent
    ? props.traffic.find((snapshot) => snapshot.agentId === selectedAgent.id) ?? null
    : null;
  const selectedDependencies = selectedIssue
    ? selectedIssue.blockedByIds
        .map((dependencyId) => props.issues.find((issue) => issue.id === dependencyId) ?? null)
        .filter((issue): issue is BoardIssue => Boolean(issue))
    : [];
  const selectedIssueKey = selectedIssue?.id ?? null;
  const visibleActivity =
    selectedIssueKey && activityState.issueId === selectedIssueKey ? activityState.items : [];
  const activityError =
    selectedIssueKey && activityState.issueId === selectedIssueKey ? activityState.error : null;
  const isActivityLoading =
    Boolean(selectedIssueKey) && activityState.issueId !== selectedIssueKey && activityError === null;
  const completedIssues = assignedIssues.filter((issue) => issue.lane === "done").length;

  useEffect(() => {
    if (!selectedIssue) {
      return;
    }

    let cancelled = false;

    void api
      .getIssueActivity(props.companyId, selectedIssue.id)
      .then((items) => {
        if (cancelled) {
          return;
        }

        setActivityState({
          error: null,
          issueId: selectedIssue.id,
          items,
        });
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setActivityState({
          error: error instanceof Error ? error.message : "Unable to load issue activity.",
          issueId: selectedIssue.id,
          items: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [props.companyId, selectedIssue]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Agents"
        title="Track every role in the squad."
        description="Pick a role, then inspect one workstream at a time with a focused issue timeline."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={<Bot className="h-4 w-4" />}
          label="Roles"
          value={String(props.agents.length)}
          hint={`${props.agents.filter((agent) => agent.status === "working").length} actively working`}
        />
        <StatTile
          icon={<Layers3 className="h-4 w-4" />}
          label="Assigned work"
          value={String(props.issues.filter((issue) => issue.assigneeAgentId).length)}
          hint="Issues currently attached to a role"
        />
        <StatTile
          icon={<Gauge className="h-4 w-4" />}
          label="Open threads"
          value={String(props.traffic.reduce((total, snapshot) => total + snapshot.activeThreads, 0))}
          hint="Concurrent tracked execution threads"
        />
        <StatTile
          icon={<Activity className="h-4 w-4" />}
          label="Escalations"
          value={String(props.inbox.filter((item) => item.fromAgentId).length)}
          hint="Messages raised by roles in this squad"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[320px,minmax(0,1fr)]">
        <div className="space-y-2">
          {props.agents.map((agent) => {
            const active = agent.id === selectedAgent?.id;

            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => props.onSelectAgent(agent.id)}
                className={cn(
                  "w-full rounded-[24px] border px-4 py-4 text-left transition",
                  active
                    ? "border-primary/28 bg-primary/[0.08]"
                    : "border-white/8 bg-white/[0.02] hover:border-white/14 hover:bg-white/[0.04]",
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-base font-medium text-white">{agent.title}</div>
                    <div className="mt-1 text-sm text-white/56">{agent.name}</div>
                  </div>
                  <span
                    className={cn(
                      "mt-1 h-2.5 w-2.5 rounded-full",
                      agent.status === "working"
                        ? "bg-primary shadow-[0_0_14px_rgba(85,232,255,0.72)]"
                        : agent.status === "blocked"
                          ? "bg-rose-300"
                          : "bg-white/24",
                    )}
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.16em] text-white/38">
                  <span>{agent.department}</span>
                  <span className="h-1 w-1 rounded-full bg-white/14" />
                  <span>{agent.activeTasks} active</span>
                  <span className="h-1 w-1 rounded-full bg-white/14" />
                  <span>{agent.model}</span>
                </div>
              </button>
            );
          })}
        </div>

        {selectedAgent ? (
          <div className="space-y-6">
            <div className="border-b border-white/8 pb-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">
                    {selectedAgent.department}
                  </div>
                  <h3 className="mt-2 font-display text-3xl tracking-tight text-white">
                    {selectedAgent.title}
                  </h3>
                  <p className="mt-2 text-base text-white/62">{selectedAgent.name}</p>
                </div>
                <Badge className={cn("capitalize", agentStatusClasses(selectedAgent.status))}>
                  {selectedAgent.status}
                </Badge>
              </div>
              <p className="mt-5 max-w-3xl text-sm leading-7 text-white/66">
                {selectedAgent.roleSummary}
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="text-xs uppercase tracking-[0.18em] text-white/42">Adapter</div>
                  <div className="mt-2 text-white">{selectedAgent.adapterKind}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="text-xs uppercase tracking-[0.18em] text-white/42">Model</div>
                  <div className="mt-2 text-white">{selectedAgent.model}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="text-xs uppercase tracking-[0.18em] text-white/42">Budget</div>
                  <div className="mt-2 text-white">{formatCurrency(selectedAgent.budgetMonthlyUsd)}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="text-xs uppercase tracking-[0.18em] text-white/42">
                    Execution load
                  </div>
                  <div className="mt-2 text-white">
                    {selectedTraffic ? `${selectedTraffic.utilization}%` : `${selectedAgent.progress}%`}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[0.98fr,1.02fr]">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[11px] uppercase tracking-[0.24em] text-white/38">
                    Current work
                  </div>
                  <div className="text-sm text-white/42">
                    {openIssues.length} open
                    {completedIssues > 0 ? ` · ${completedIssues} done` : ""}
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {openIssues.length > 0 ? (
                    openIssues.map((issue) => (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => props.onSelectIssue(issue.id)}
                        className={cn(
                          "w-full rounded-[24px] border p-4 text-left transition",
                          props.selectedIssueId === issue.id
                            ? "border-primary/28 bg-primary/[0.08]"
                            : "border-white/8 bg-white/[0.03] hover:border-white/14 hover:bg-white/[0.05]",
                        )}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="text-base font-medium text-white">{issue.title}</div>
                            <div className="mt-2 text-sm text-white/56">{issue.summary}</div>
                          </div>
                          <Badge className={cn("capitalize", issueStatusClasses(issue.lane))}>
                            {laneLabel(issue.lane)}
                          </Badge>
                        </div>
                        <div className="mt-4">
                          <ProgressBar progress={issue.progress} />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-3 text-xs uppercase tracking-[0.18em] text-white/36">
                          <span>{issue.estimateHours}h estimate</span>
                          <span>{formatCurrency(issue.spentUsd)} spent</span>
                          <span>{issue.priority}</span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <EmptyState title="No open work" body="This role does not currently own an active issue." />
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-[0.24em] text-white/38">
                  Issue timeline
                </div>
                <div className="mt-4 rounded-[28px] border border-white/8 bg-black/30 p-4">
                  {selectedIssue ? (
                    <div className="space-y-4">
                      <div className="border-b border-white/8 pb-4">
                        <div className="text-base font-medium text-white">{selectedIssue.title}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.16em] text-white/34">
                          <span>{laneLabel(selectedIssue.lane)}</span>
                          <span className="h-1 w-1 rounded-full bg-white/14" />
                          <span>{selectedIssue.progress}% complete</span>
                          {selectedDependencies.length > 0 ? (
                            <>
                              <span className="h-1 w-1 rounded-full bg-white/14" />
                              <span>{selectedDependencies.length} dependencies</span>
                            </>
                          ) : null}
                        </div>
                        <div className="mt-3 text-sm leading-7 text-white/56">
                          {issueStatusHint(selectedIssue, selectedDependencies)}
                        </div>
                      </div>

                      {activityError ? (
                        <div className="rounded-[20px] border border-rose-400/20 bg-rose-400/[0.08] px-4 py-4 text-sm text-rose-100">
                          {activityError}
                        </div>
                      ) : null}

                      {isActivityLoading ? (
                        <div className="text-sm leading-7 text-white/48">
                          Loading issue activity...
                        </div>
                      ) : visibleActivity.length > 0 ? (
                        <div className="space-y-3">
                          {visibleActivity.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="text-sm font-medium text-white">{item.title}</div>
                                  <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/34">
                                    {activityLabel(item.kind)}
                                  </div>
                                </div>
                                <div className="text-xs text-white/34">
                                  {formatDateTime(item.createdAt)}
                                </div>
                              </div>
                              <p className="mt-3 text-sm leading-7 text-white/62">{item.body}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-sm leading-7 text-white/48">
                          No issue activity captured yet.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm leading-7 text-white/48">
                      Select a workstream to inspect its activity.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState title="No roles yet" body="Create the first role in Squad to start assigning work." />
        )}
      </div>
    </div>
  );
}
