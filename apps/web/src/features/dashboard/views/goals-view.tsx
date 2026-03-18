import type { Dispatch, FormEvent, SetStateAction } from "react";
import type {
  BoardIssue,
  CompanyGoal,
  GoalIssueDraft,
  GoalPlanDraft,
  OrgAgent,
} from "@squadron/shared";
import { ArrowRight, RefreshCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "../dashboard-shared";
import type { BusyAction, GoalFormState, GoalValidationResult } from "../types";
import { issueStatusClasses, goalStatusClasses } from "../utils";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

const objectivePromptExamples = [
  "Launch a YouTube thumbnail SaaS to $25k MRR.",
  "Reduce churn below 3% for the next quarter.",
  "Ship an AI research workflow for enterprise teams.",
  "Grow weekly active users by 30% in 90 days.",
];

function isBoardIssue(issue: BoardIssue | GoalIssueDraft): issue is BoardIssue {
  return "blockedByIds" in issue;
}

function getDependencyCount(issue: BoardIssue | GoalIssueDraft) {
  return isBoardIssue(issue) ? issue.blockedByIds.length : issue.blockedByCount;
}

function getIssueLane(issue: BoardIssue | GoalIssueDraft) {
  return issue.lane.replace("_", " ");
}

export function GoalsView(props: {
  agents: OrgAgent[];
  busyAction: BusyAction;
  canDraftObjectives: boolean;
  error: string | null;
  goal: CompanyGoal | null;
  goalDraft: GoalPlanDraft | null;
  goalDraftInput: string;
  goalForm: GoalFormState;
  issuePreview: Array<BoardIssue | GoalIssueDraft>;
  milestoneIssueCount: number;
  onGoalDraftInputChange: (value: string) => void;
  onGoalDraftSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onGoalSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReassignGoal: () => void;
  onRunGoal: () => void;
  reassignDisabled: boolean;
  runDisabled: boolean;
  runLabel: string;
  setGoalForm: Dispatch<SetStateAction<GoalFormState>>;
  taskCount: number;
  validation: GoalValidationResult;
}) {
  const agentMap = new Map(props.agents.map((agent) => [agent.id, agent]));
  const isDraftingObjective = props.busyAction === "goal-draft";
  const isCreatingGoal = props.busyAction === "goal";
  const isReassigningGoal = props.busyAction === "goal-reassign";
  const visibleDraft = isDraftingObjective ? null : props.goalDraft;
  const previewLabel = visibleDraft ? "Plan preview" : props.goal ? "Current plan" : "Workstreams";
  const workstreamSummary = visibleDraft
    ? `${visibleDraft.issuePreview.length} proposed workstreams, ${visibleDraft.issuePreview.filter((issue) => issue.milestone).length} milestones.`
    : `${props.taskCount} tracked workstreams, ${props.milestoneIssueCount} milestones.`;
  const showTitleError = Boolean(visibleDraft) || props.goalForm.title.trim().length > 0;
  const showTargetMetricError =
    Boolean(visibleDraft) || props.goalForm.targetMetric.trim().length > 0;
  const showDescriptionError =
    Boolean(visibleDraft) || props.goalForm.description.trim().length > 0;

  return (
    <div className="mx-auto max-w-[980px] space-y-6">
      <div className="border-b border-white/8 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">Goals</div>
            <h2 className="mt-2 font-display text-4xl tracking-tight text-white sm:text-5xl">
              Objectives
            </h2>
            <p className="mt-3 text-base leading-7 text-white/62">
              Set the direction. The squad turns it into a plan, pushes only necessary
              questions upward, and routes milestones into the inbox.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {props.goal ? (
              <Button
                variant="outline"
                disabled={props.reassignDisabled}
                onClick={props.onReassignGoal}
              >
                <RefreshCcw className="h-4 w-4" />
                {isReassigningGoal ? "Reassigning..." : "Reassign work"}
              </Button>
            ) : null}
            <Button disabled={props.runDisabled} onClick={props.onRunGoal}>
              {props.runLabel}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {props.goal ? (
        <div className="rounded-[28px] border border-white/8 bg-white/[0.03] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <Badge className={cn("capitalize", goalStatusClasses(props.goal.status))}>
                  {props.goal.status}
                </Badge>
                <span className="text-sm text-white/42">
                  {formatDateTime(props.goal.createdAt)}
                </span>
              </div>
              <h3 className="mt-4 text-2xl font-display text-white">{props.goal.title}</h3>
              <p className="mt-3 text-sm leading-7 text-white/62">{props.goal.description}</p>
            </div>
            <div className="grid gap-3 text-sm text-white/54 sm:text-right">
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-white/32">Target</div>
                <div className="mt-2 text-white">{props.goal.targetMetric}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-white/32">Budget</div>
                <div className="mt-2 text-white">
                  {formatCurrency(props.goal.spentUsd)} / {formatCurrency(props.goal.budgetCapUsd)}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-6 border-t border-white/8 pt-6">
        <div>
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/38">
            New objective
          </div>
          <h3 className="mt-2 font-display text-3xl tracking-tight text-white">
            Give the squad a business objective
          </h3>
        </div>

        <form className="space-y-4" onSubmit={props.onGoalDraftSubmit}>
          <Textarea
            rows={4}
            value={props.goalDraftInput}
            onChange={(event) => props.onGoalDraftInputChange(event.target.value)}
            placeholder="Build the leading thumbnail generation platform for YouTube creators."
            className="min-h-[132px] rounded-[24px] border-white/10 bg-white/[0.03] px-5 py-4 text-base text-white placeholder:text-white/24 focus:border-primary/70"
            disabled={isDraftingObjective || isCreatingGoal}
          />

          <div className="flex flex-wrap gap-2">
            {objectivePromptExamples.map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-white/58 transition hover:border-white/18 hover:text-white"
                onClick={() => props.onGoalDraftInputChange(example)}
              >
                {example}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="submit"
              size="lg"
              disabled={
                !props.goalDraftInput.trim() ||
                isDraftingObjective ||
                isCreatingGoal ||
                !props.canDraftObjectives
              }
              className="min-w-[210px]"
            >
              {isDraftingObjective
                ? "Planning objective..."
                : visibleDraft
                  ? "Redraft objective"
                  : "Draft objective"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>

        {!props.canDraftObjectives ? (
          <EmptyState
            title="No ready adapter"
            body="Bring one adapter online to have the squad break the objective into a draft plan."
          />
        ) : null}

        {visibleDraft?.assistantSummary ? (
          <p className="text-sm leading-7 text-white/62">{visibleDraft.assistantSummary}</p>
        ) : null}

        {visibleDraft?.questions.length ? (
          <div className="space-y-3">
            <div className="text-[11px] uppercase tracking-[0.24em] text-white/34">
              Open questions
            </div>
            <div className="space-y-2">
              {visibleDraft.questions.map((question) => (
                <div
                  key={question}
                  className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-white/72"
                >
                  {question}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {visibleDraft?.warnings.length ? (
          <div className="rounded-[20px] border border-amber-300/18 bg-amber-300/[0.06] px-4 py-4 text-sm leading-7 text-amber-100/88">
            {visibleDraft.warnings.join(" ")}
          </div>
        ) : null}

        {!isDraftingObjective ? (
          <form className="space-y-4 border-t border-white/8 pt-6" onSubmit={props.onGoalSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Objective
                </span>
                <Input
                  value={props.goalForm.title}
                  onChange={(event) =>
                    props.setGoalForm((current) => ({ ...current, title: event.target.value }))
                  }
                  placeholder="Objective title"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
                {showTitleError && props.validation.errors.title ? (
                  <div className="text-xs text-rose-200">{props.validation.errors.title}</div>
                ) : null}
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Target metric
                </span>
                <Input
                  value={props.goalForm.targetMetric}
                  onChange={(event) =>
                    props.setGoalForm((current) => ({
                      ...current,
                      targetMetric: event.target.value,
                    }))
                  }
                  placeholder="Target metric or milestone"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
                {showTargetMetricError && props.validation.errors.targetMetric ? (
                  <div className="text-xs text-rose-200">
                    {props.validation.errors.targetMetric}
                  </div>
                ) : null}
              </label>
            </div>

            <label className="block space-y-2">
              <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                Objective brief
              </span>
              <Textarea
                rows={5}
                value={props.goalForm.description}
                onChange={(event) =>
                  props.setGoalForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Describe the outcome, the wedge, and any hard constraints."
                className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
              />
              {showDescriptionError && props.validation.errors.description ? (
                <div className="text-xs text-rose-200">{props.validation.errors.description}</div>
              ) : null}
            </label>

            <label className="block max-w-[240px] space-y-2">
              <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                Budget cap
              </span>
              <Input
                type="number"
                min="100"
                step="100"
                value={props.goalForm.budgetCapUsd}
                onChange={(event) =>
                  props.setGoalForm((current) => ({
                    ...current,
                    budgetCapUsd: event.target.value,
                  }))
                }
                placeholder="10000"
                className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
              />
              {props.validation.errors.budgetCapUsd ? (
                <div className="text-xs text-rose-200">
                  {props.validation.errors.budgetCapUsd}
                </div>
              ) : null}
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-white/42">{workstreamSummary}</div>
              <Button
                type="submit"
                size="lg"
                disabled={!props.validation.isValid || isCreatingGoal}
                className="min-w-[210px] bg-[linear-gradient(135deg,#6af7ff_0%,#5ac6ff_52%,#84f0ff_100%)] text-slate-950 shadow-[0_14px_40px_rgba(90,198,255,0.28)] transition hover:brightness-105 disabled:bg-white/10 disabled:text-white/36 disabled:shadow-none"
              >
                {isCreatingGoal ? "Creating objective..." : "Create objective"}
              </Button>
            </div>
          </form>
        ) : null}

        {props.error ? (
          <div className="rounded-[20px] border border-rose-400/20 bg-rose-400/[0.08] px-4 py-4 text-sm text-rose-100">
            {props.error}
          </div>
        ) : null}

        <div className="space-y-3 border-t border-white/8 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] uppercase tracking-[0.24em] text-white/34">
              {previewLabel}
            </div>
            {visibleDraft ? (
              <div className="text-sm text-white/42">Drafted before the objective is committed.</div>
            ) : null}
          </div>
          {props.issuePreview.length > 0 ? (
            <div className="space-y-3">
              {props.issuePreview.map((issue, index) => {
                const assignee = issue.assigneeAgentId
                  ? agentMap.get(issue.assigneeAgentId)
                  : null;
                const dependencyCount = getDependencyCount(issue);

                return (
                  <div
                    key={isBoardIssue(issue) ? issue.id : `${issue.title}-${index}`}
                    className="rounded-[24px] border border-white/8 bg-white/[0.03] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 max-w-3xl">
                        <div className="text-base font-medium text-white">{issue.title}</div>
                        <p className="mt-2 text-sm leading-6 text-white/58">{issue.summary}</p>
                      </div>
                      <Badge className={cn("capitalize", issueStatusClasses(issue.lane))}>
                        {getIssueLane(issue)}
                      </Badge>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 text-xs uppercase tracking-[0.18em] text-white/38">
                      <span>{issue.priority}</span>
                      <span className="h-1 w-1 rounded-full bg-white/14" />
                      <span>{issue.estimateHours}h estimate</span>
                      {dependencyCount > 0 ? (
                        <>
                          <span className="h-1 w-1 rounded-full bg-white/14" />
                          <span>{dependencyCount} dependencies</span>
                        </>
                      ) : null}
                      {issue.milestone ? (
                        <>
                          <span className="h-1 w-1 rounded-full bg-white/14" />
                          <span>Milestone</span>
                        </>
                      ) : null}
                      {assignee ? (
                        <>
                          <span className="h-1 w-1 rounded-full bg-white/14" />
                          <span>
                            {assignee.title} · {assignee.name}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No workstreams yet"
              body="Draft an objective to preview how the squad will break the work down."
            />
          )}
        </div>
      </div>
    </div>
  );
}
