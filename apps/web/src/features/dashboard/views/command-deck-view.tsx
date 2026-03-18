import type { BoardIssue, CompanyGoal, DashboardData, InboxItem } from "@squadron/shared";
import { governanceModeLabels } from "@squadron/shared";
import { Badge } from "@/components/ui/badge";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { insetPanelClassName, panelClassName } from "../config";
import { EmptyState, PageHeader } from "../dashboard-shared";
import { goalStatusClasses, issueStatusClasses } from "../utils";

function inboxKindLabel(kind: InboxItem["kind"]) {
  return {
    decision: "Review",
    handoff: "Handoff",
    milestone: "Milestone",
    risk: "Blocked",
  }[kind];
}

function OverviewMetric(props: {
  caption: string;
  label: string;
  value: string;
}) {
  return (
    <div className={cn(insetPanelClassName, "rounded-[22px] px-4 py-4")}>
      <div className="text-[11px] uppercase tracking-[0.18em] text-white/34">{props.label}</div>
      <div className="mt-2 text-lg font-medium text-white">{props.value}</div>
      <div className="mt-1 text-sm text-white/46">{props.caption}</div>
    </div>
  );
}

function OverviewIssueRow(props: { issue: BoardIssue }) {
  return (
    <div className="rounded-[22px] border border-white/8 bg-white/[0.03] px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base font-medium text-white">{props.issue.title}</div>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-white/56">
            {props.issue.summary}
          </p>
        </div>
        <Badge className={cn("capitalize", issueStatusClasses(props.issue.lane))}>
          {props.issue.lane.replace("_", " ")}
        </Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs uppercase tracking-[0.16em] text-white/34">
        <span>{props.issue.priority}</span>
        <span>{props.issue.estimateHours}h</span>
        {props.issue.milestone ? <span>Milestone</span> : null}
      </div>
    </div>
  );
}

function OverviewInboxRow(props: { item: InboxItem }) {
  return (
    <div className="rounded-[22px] border border-white/8 bg-white/[0.03] px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.18em] text-white/34">
              {inboxKindLabel(props.item.kind)}
            </span>
            <span className="h-1 w-1 rounded-full bg-white/14" />
            <span className="text-xs text-white/34">{formatDateTime(props.item.createdAt)}</span>
          </div>
          <div className="mt-2 text-base font-medium text-white">{props.item.subject}</div>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-white/56">{props.item.body}</p>
        </div>
      </div>
    </div>
  );
}

export function CommandDeckView(props: {
  activeIssueCount: number;
  blockedIssueCount: number;
  dashboard: DashboardData;
  focusIssues: BoardIssue[];
  goal: CompanyGoal | null;
  openInboxCount: number;
  recentInbox: InboxItem[];
}) {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Overview"
        title={props.goal ? "What matters now." : "Overview"}
        description={
          props.goal
            ? "Keep an eye on the current objective, what needs your input, and the work the squad is moving right now."
            : "Create an objective to generate a board and give the squad something to execute."
        }
        actions={
          props.goal ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-white/54">
              {governanceModeLabels[props.dashboard.company.governanceMode]}
            </div>
          ) : undefined
        }
      />

      {props.goal ? (
        <>
          <div className={cn(panelClassName, "p-6")}>
            <div className="space-y-5">
              <div className="space-y-3">
                <Badge className={cn("capitalize", goalStatusClasses(props.goal.status))}>
                  {props.goal.status}
                </Badge>
                <div>
                  <h2 className="font-display text-3xl tracking-tight text-white">
                    {props.goal.title}
                  </h2>
                  <p className="mt-3 max-w-4xl text-sm leading-7 text-white/62">
                    {props.goal.description}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <OverviewMetric
                  label="Target"
                  value={props.goal.targetMetric}
                  caption="Primary success metric"
                />
                <OverviewMetric
                  label="Spend"
                  value={`${formatCurrency(props.goal.spentUsd)} / ${formatCurrency(props.goal.budgetCapUsd)}`}
                  caption="Current objective spend"
                />
                <OverviewMetric
                  label="Open work"
                  value={String(props.activeIssueCount)}
                  caption={
                    props.blockedIssueCount > 0
                      ? `${props.blockedIssueCount} blocked`
                      : "Execution moving"
                  }
                />
                <OverviewMetric
                  label="Waiting on you"
                  value={String(props.openInboxCount)}
                  caption={
                    props.openInboxCount > 0
                      ? "Inbox items need a decision"
                      : "Nothing waiting right now"
                  }
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[0.92fr,1.08fr]">
            <section className={cn(panelClassName, "p-6")}>
              <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-4">
                <div>
                  <h3 className="font-display text-xl text-white">Waiting on you</h3>
                  <p className="mt-2 text-sm leading-6 text-white/52">
                    Reviews, blockers, and exceptions that need a decision.
                  </p>
                </div>
                <div className="text-sm text-white/42">
                  {props.openInboxCount > 0 ? `${props.openInboxCount} open` : "Clear"}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {props.recentInbox.length > 0 ? (
                  props.recentInbox.map((item) => <OverviewInboxRow key={item.id} item={item} />)
                ) : (
                  <EmptyState
                    title="Nothing waiting"
                    body="The inbox is clear. New reviews or blockers will appear here when the squad needs you."
                  />
                )}
              </div>
            </section>

            <section className={cn(panelClassName, "p-6")}>
              <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-4">
                <div>
                  <h3 className="font-display text-xl text-white">In motion</h3>
                  <p className="mt-2 text-sm leading-6 text-white/52">
                    The workstreams the squad is actively pushing forward next.
                  </p>
                </div>
                <div className="text-sm text-white/42">
                  {props.blockedIssueCount > 0
                    ? `${props.activeIssueCount} open · ${props.blockedIssueCount} blocked`
                    : `${props.activeIssueCount} open`}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {props.focusIssues.length > 0 ? (
                  props.focusIssues.map((issue) => <OverviewIssueRow key={issue.id} issue={issue} />)
                ) : (
                  <EmptyState
                    title="No active work"
                    body="Nothing is moving right now. Open the board to start or advance execution."
                  />
                )}
              </div>
            </section>
          </div>
        </>
      ) : (
        <EmptyState
          title="No active objective"
          body="Create an objective to generate a board, assign workstreams, and start execution."
        />
      )}
    </div>
  );
}
