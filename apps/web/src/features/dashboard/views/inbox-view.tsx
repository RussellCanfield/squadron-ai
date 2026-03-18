import { useEffect, useMemo, useState } from "react";
import type { BoardIssue, InboxItem, IssueActivityItem, OrgAgent } from "@squadron/shared";
import { AlertTriangle, ArrowUpRight, CheckCheck, MailQuestion, ShieldAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import { EmptyState, PageHeader, StatTile } from "../dashboard-shared";
import type { BusyAction } from "../types";

function inboxKindLabel(kind: InboxItem["kind"]) {
  return {
    decision: "Review needed",
    handoff: "Handoff",
    milestone: "Milestone",
    risk: "Blocked",
  }[kind];
}

function inboxKindTone(kind: InboxItem["kind"]) {
  return {
    decision: "border-primary/18 bg-primary/[0.06] text-primary",
    handoff: "border-white/10 bg-white/[0.04] text-white/72",
    milestone: "border-emerald-400/16 bg-emerald-400/[0.08] text-emerald-200",
    risk: "border-amber-300/18 bg-amber-300/[0.08] text-amber-200",
  }[kind];
}

function activityLabel(kind: IssueActivityItem["kind"]) {
  return {
    status: "Status",
    assignment: "Assignment",
    review: "Review",
    delivery: "Delivery",
    note: "Update",
  }[kind];
}

export function InboxView(props: {
  agentMap: Map<string, OrgAgent>;
  busyAction: BusyAction;
  companyId: string;
  issues: BoardIssue[];
  onCloseItem: (inboxId: string) => void;
  onOpenIssue: (issueId: string) => void;
  onRespondToReview: (
    inboxId: string,
    input: {
      action: "approve" | "request_changes";
      feedback: string;
    },
  ) => void;
  openInboxCount: number;
  reviewInboxCount: number;
  riskInboxCount: number;
  sortedInbox: InboxItem[];
  unreadInboxCount: number;
}) {
  const isClosingItem = props.busyAction === "inbox";
  const [selectedInboxId, setSelectedInboxId] = useState<string | null>(null);
  const [activityState, setActivityState] = useState<{
    error: string | null;
    issueId: string | null;
    items: IssueActivityItem[];
  }>({
    error: null,
    issueId: null,
    items: [],
  });
  const [reviewFeedback, setReviewFeedback] = useState("");
  const [reviewFeedbackError, setReviewFeedbackError] = useState<string | null>(null);
  const issueMap = useMemo(
    () => new Map(props.issues.map((issue) => [issue.id, issue])),
    [props.issues],
  );
  const selectedItem =
    props.sortedInbox.find((item) => item.id === selectedInboxId) ?? null;
  const selectedIssue = selectedItem?.issueId
    ? issueMap.get(selectedItem.issueId) ?? null
    : null;
  const selectedIssueId = selectedItem?.issueId ?? null;
  const visibleActivity =
    selectedIssueId && activityState.issueId === selectedIssueId ? activityState.items : [];
  const activityError =
    selectedIssueId && activityState.issueId === selectedIssueId ? activityState.error : null;
  const isActivityLoading =
    Boolean(selectedIssueId) && activityState.issueId !== selectedIssueId && activityError === null;
  const latestAgentUpdate =
    visibleActivity.find((item) => ["note", "review", "delivery"].includes(item.kind)) ??
    visibleActivity[0] ??
    null;
  const recentActivity = latestAgentUpdate
    ? visibleActivity.filter((item) => item.id !== latestAgentUpdate.id).slice(0, 4)
    : visibleActivity.slice(0, 4);
  const isSubmittingReview = props.busyAction === "inbox";
  const canRespondToReview =
    selectedItem?.kind === "decision" && selectedIssue?.lane === "review";

  function openInboxDetail(inboxId: string) {
    setSelectedInboxId(inboxId);
    setReviewFeedback("");
    setReviewFeedbackError(null);
  }

  function closeInboxDetail() {
    setSelectedInboxId(null);
    setReviewFeedback("");
    setReviewFeedbackError(null);
  }

  useEffect(() => {
    if (!selectedIssueId) {
      return;
    }

    let cancelled = false;

    void api
      .getIssueActivity(props.companyId, selectedIssueId)
      .then((items) => {
        if (cancelled) {
          return;
        }

        setActivityState({
          error: null,
          issueId: selectedIssueId,
          items,
        });
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setActivityState({
          error: error instanceof Error ? error.message : "Unable to load issue activity.",
          issueId: selectedIssueId,
          items: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [props.companyId, selectedIssueId]);

  function handleReviewResponse(action: "approve" | "request_changes") {
    if (!selectedItem) {
      return;
    }

    const feedback = reviewFeedback.trim();

    if (action === "request_changes" && feedback.length < 4) {
      setReviewFeedbackError("Add a short note so the agent knows what to change.");
      return;
    }

    setReviewFeedbackError(null);
    props.onRespondToReview(selectedItem.id, {
      action,
      feedback,
    });
    closeInboxDetail();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Only what needs you."
        description="Reviews, blockers, and exceptions that need a decision before the squad can keep moving."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <StatTile
          icon={<MailQuestion className="h-4 w-4" />}
          label="Open queue"
          value={String(props.openInboxCount)}
          hint="Actionable items waiting on you"
        />
        <StatTile
          icon={<CheckCheck className="h-4 w-4" />}
          label="Reviews"
          value={String(props.reviewInboxCount)}
          hint="Drafts or checkpoints ready for review"
        />
        <StatTile
          icon={<ShieldAlert className="h-4 w-4" />}
          label="Blockers"
          value={String(props.riskInboxCount)}
          hint="Issues the squad cannot clear alone"
        />
      </div>

      {props.sortedInbox.length > 0 ? (
        <div className="space-y-3">
          {props.sortedInbox.map((item) => {
            const fromAgent = item.fromAgentId ? props.agentMap.get(item.fromAgentId) ?? null : null;
            const linkedIssue = item.issueId ? issueMap.get(item.issueId) ?? null : null;
            const needsReviewResponse = item.kind === "decision" && linkedIssue?.lane === "review";

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openInboxDetail(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openInboxDetail(item.id);
                  }
                }}
                className={cn(
                  "rounded-[24px] border px-5 py-5 transition cursor-pointer hover:border-white/14 hover:bg-white/[0.04]",
                  item.status === "unread"
                    ? "border-primary/18 bg-primary/[0.05]"
                    : "border-white/8 bg-white/[0.03]",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] uppercase tracking-[0.22em]",
                          inboxKindTone(item.kind),
                        )}
                      >
                        {inboxKindLabel(item.kind)}
                      </span>
                      {item.status === "unread" ? (
                        <Badge variant="outline" className="border-primary/20 text-primary">
                          New
                        </Badge>
                      ) : null}
                    </div>
                    <div>
                      <h3 className="text-lg font-medium text-white">{item.subject}</h3>
                      <p className="mt-2 max-w-3xl text-sm leading-7 text-white/62">{item.body}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.18em] text-white/38">
                      <span>{fromAgent ? `${fromAgent.title} · ${fromAgent.name}` : "System"}</span>
                      <span className="h-1 w-1 rounded-full bg-white/14" />
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </div>

                  {!needsReviewResponse ? (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Close inbox item"
                        className="h-9 w-9 rounded-full p-0"
                        disabled={isClosingItem}
                        onClick={(event) => {
                          event.stopPropagation();
                          props.onCloseItem(item.id);
                          if (selectedInboxId === item.id) {
                            closeInboxDetail();
                          }
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="Inbox clear"
          body="The squad can keep moving without you right now. Reviews, blockers, and exceptions will show up here when human input is required."
        />
      )}

      {props.unreadInboxCount > 0 ? (
        <div className="flex items-center gap-2 text-sm text-white/46">
          <AlertTriangle className="h-4 w-4 text-primary" />
          {props.unreadInboxCount} new {props.unreadInboxCount === 1 ? "item" : "items"} need review.
        </div>
      ) : null}

      {selectedItem ? (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            aria-label="Close inbox detail"
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={closeInboxDetail}
          />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-[520px] flex-col border-l border-white/10 bg-[linear-gradient(180deg,rgba(9,13,19,0.98),rgba(5,8,12,0.98))] shadow-[0_24px_80px_rgba(0,0,0,0.42)]">
            <div className="border-b border-white/8 px-5 py-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] uppercase tracking-[0.22em]",
                        inboxKindTone(selectedItem.kind),
                      )}
                    >
                      {inboxKindLabel(selectedItem.kind)}
                    </span>
                    {selectedItem.status === "unread" ? (
                      <Badge variant="outline" className="border-primary/20 text-primary">
                        New
                      </Badge>
                    ) : null}
                  </div>
                  <h3 className="mt-3 font-display text-3xl tracking-tight text-white">
                    {selectedItem.subject}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close inbox detail"
                  onClick={closeInboxDetail}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/56 transition hover:bg-white/[0.06] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              <div className="space-y-6">
                <section className="space-y-3">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">Details</div>
                  <p className="text-sm leading-7 text-white/68">{selectedItem.body}</p>
                </section>

                <section className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-4">
                    <div className="text-[11px] uppercase tracking-[0.18em] text-white/34">Raised by</div>
                    <div className="mt-2 text-sm text-white">
                      {selectedItem.fromAgentId
                        ? `${props.agentMap.get(selectedItem.fromAgentId)?.title ?? "Role"} · ${props.agentMap.get(selectedItem.fromAgentId)?.name ?? "Unknown"}`
                        : "System"}
                    </div>
                  </div>
                  <div className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-4">
                    <div className="text-[11px] uppercase tracking-[0.18em] text-white/34">Opened</div>
                    <div className="mt-2 text-sm text-white">{formatDateTime(selectedItem.createdAt)}</div>
                  </div>
                </section>

                {selectedIssue ? (
                  <section className="space-y-3">
                    <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">Linked workstream</div>
                    <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-base font-medium text-white">{selectedIssue.title}</div>
                          <p className="mt-2 text-sm leading-6 text-white/58">{selectedIssue.summary}</p>
                        </div>
                        <Badge variant="outline" className="capitalize">
                          {selectedIssue.lane.replace("_", " ")}
                        </Badge>
                      </div>
                    </div>
                  </section>
                ) : null}

                {selectedIssue ? (
                  <section className="space-y-3">
                    <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">
                      Latest agent update
                    </div>

                    {activityError ? (
                      <div className="rounded-[20px] border border-rose-400/20 bg-rose-400/[0.08] px-4 py-4 text-sm text-rose-100">
                        {activityError}
                      </div>
                    ) : isActivityLoading ? (
                      <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4 text-sm text-white/52">
                        Loading activity...
                      </div>
                    ) : latestAgentUpdate ? (
                      <div className="rounded-[20px] border border-primary/14 bg-primary/[0.05] px-4 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-medium text-white">
                              {latestAgentUpdate.title}
                            </div>
                            <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/34">
                              {activityLabel(latestAgentUpdate.kind)}
                            </div>
                          </div>
                          <div className="text-xs text-white/34">
                            {formatDateTime(latestAgentUpdate.createdAt)}
                          </div>
                        </div>
                        <p className="mt-3 text-sm leading-7 text-white/66">
                          {latestAgentUpdate.body}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4 text-sm text-white/52">
                        No linked activity captured yet.
                      </div>
                    )}
                  </section>
                ) : null}

                {canRespondToReview ? (
                  <section className="space-y-3">
                    <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">
                      Review response
                    </div>
                    <div className="space-y-3 rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                      <p className="text-sm leading-7 text-white/60">
                        Approve to mark this workstream complete, or send a short revision note back
                        to the agent.
                      </p>
                      <Textarea
                        value={reviewFeedback}
                        onChange={(event) => {
                          setReviewFeedback(event.target.value);
                          if (reviewFeedbackError) {
                            setReviewFeedbackError(null);
                          }
                        }}
                        placeholder="Optional on approve. Required if you want changes."
                        className="min-h-[112px] rounded-[18px] border-white/10 bg-black/25"
                      />
                      {reviewFeedbackError ? (
                        <div className="text-sm text-rose-200">{reviewFeedbackError}</div>
                      ) : null}
                    </div>
                  </section>
                ) : null}

                {recentActivity.length > 0 ? (
                  <section className="space-y-3">
                    <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">
                      Recent activity
                    </div>
                    <div className="space-y-3">
                      {recentActivity.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-4"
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
                          <p className="mt-3 text-sm leading-7 text-white/58">{item.body}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            </div>

            <div className="border-t border-white/8 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {canRespondToReview ? (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleReviewResponse("request_changes")}
                      disabled={isSubmittingReview}
                    >
                      Request changes
                    </Button>
                    <div className="flex flex-wrap items-center gap-3">
                      {selectedItem.issueId ? (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            props.onOpenIssue(selectedItem.issueId!);
                            closeInboxDetail();
                          }}
                        >
                          Go to board
                          <ArrowUpRight className="h-4 w-4" />
                        </Button>
                      ) : null}
                      <Button
                        onClick={() => handleReviewResponse("approve")}
                        disabled={isSubmittingReview}
                      >
                        Approve and complete
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        props.onCloseItem(selectedItem.id);
                        closeInboxDetail();
                      }}
                      disabled={isClosingItem}
                    >
                      Dismiss
                    </Button>

                    {selectedItem.issueId ? (
                      <Button
                        onClick={() => {
                          props.onOpenIssue(selectedItem.issueId!);
                          closeInboxDetail();
                        }}
                      >
                        Go to board
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
