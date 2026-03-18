import { useEffect, useState } from "react";
import type { BoardIssue, IssueActivityItem, KanbanLane, OrgAgent } from "@squadron/shared";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DraggableAttributes,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRight, GripVertical, Search, Target, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { laneMeta } from "../config";
import { EmptyState, PageHeader } from "../dashboard-shared";
import type { BusyAction } from "../types";
import { issueStatusClasses, moveBoardIssue } from "../utils";

const laneDroppablePrefix = "lane:";

function getLaneIssues(issues: BoardIssue[], lane: KanbanLane) {
  return issues.filter((issue) => issue.lane === lane);
}

function getIssuePlacement(issues: BoardIssue[], issueId: string) {
  const issue = issues.find((item) => item.id === issueId);

  if (!issue) {
    return null;
  }

  return {
    lane: issue.lane,
    position: getLaneIssues(issues, issue.lane).findIndex((item) => item.id === issueId),
  };
}

function getDropTarget(
  issues: BoardIssue[],
  activeId: string,
  overId: string,
): { lane: KanbanLane; position: number } | null {
  if (overId.startsWith(laneDroppablePrefix)) {
    const lane = overId.replace(laneDroppablePrefix, "") as KanbanLane;
    return {
      lane,
      position: getLaneIssues(issues, lane).filter((issue) => issue.id !== activeId).length,
    };
  }

  const overIssue = issues.find((issue) => issue.id === overId);
  if (!overIssue) {
    return null;
  }

  const nextLaneIssues = getLaneIssues(issues, overIssue.lane).filter(
    (issue) => issue.id !== activeId,
  );
  const position = nextLaneIssues.findIndex((issue) => issue.id === overId);

  return {
    lane: overIssue.lane,
    position: position >= 0 ? position : nextLaneIssues.length,
  };
}

function getReorderTarget(
  issues: BoardIssue[],
  activeId: string,
  overId: string,
  activeLane: KanbanLane,
) {
  const nextPlacement = getDropTarget(issues, activeId, overId);

  if (!nextPlacement || nextPlacement.lane !== activeLane) {
    return null;
  }

  return nextPlacement;
}

function filterIssues(
  issues: BoardIssue[],
  agentMap: Map<string, OrgAgent>,
  query: string,
) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return issues;
  }

  return issues.filter((issue) => {
    const assigneeName = issue.assigneeAgentId
      ? agentMap.get(issue.assigneeAgentId)?.name.toLowerCase() ?? ""
      : "";

    return (
      issue.title.toLowerCase().includes(normalizedQuery) ||
      issue.summary.toLowerCase().includes(normalizedQuery) ||
      assigneeName.includes(normalizedQuery)
    );
  });
}

function laneLabel(value: KanbanLane) {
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

function BoardCard(props: {
  assignee?: OrgAgent;
  dragging?: boolean;
  dragHandleProps?: DraggableAttributes & Record<string, unknown>;
  issue: BoardIssue;
  onSelect?: () => void;
  selected?: boolean;
  sortable?: boolean;
}) {
  return (
    <div
      role={props.onSelect ? "button" : undefined}
      tabIndex={props.onSelect ? 0 : -1}
      onClick={props.onSelect}
      onKeyDown={(event) => {
        if (!props.onSelect) {
          return;
        }

        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          props.onSelect();
        }
      }}
      className={cn(
        "rounded-[22px] border border-white/8 bg-[linear-gradient(180deg,rgba(12,16,22,0.96),rgba(8,12,17,0.92))] px-4 py-4 shadow-[0_12px_40px_rgba(0,0,0,0.22)] transition",
        props.onSelect && "cursor-pointer hover:border-white/16 hover:bg-white/[0.04]",
        props.selected && "border-primary/28 bg-primary/[0.08]",
        props.dragging && "border-primary/30 shadow-[0_20px_60px_rgba(0,0,0,0.36)]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base font-medium leading-6 text-white">{props.issue.title}</div>
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-white/56">
            {props.issue.summary}
          </p>
        </div>
        {props.sortable ? (
          <button
            type="button"
            className="mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/24 transition hover:bg-white/[0.06] hover:text-white/54"
            onClick={(event) => event.stopPropagation()}
            {...props.dragHandleProps}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/6">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#66f2ff_0%,#5ca8ff_55%,#95f6ff_100%)]"
          style={{ width: `${props.issue.progress}%` }}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.16em] text-white/34">
        <Badge className={cn("capitalize", issueStatusClasses(props.issue.lane))}>
          {props.issue.priority}
        </Badge>
        <span>{props.issue.estimateHours}h</span>
        <span className="h-1 w-1 rounded-full bg-white/12" />
        <span>{formatCurrency(props.issue.spentUsd)}</span>
        {props.issue.milestone ? (
          <>
            <span className="h-1 w-1 rounded-full bg-white/12" />
            <span>Milestone</span>
          </>
        ) : null}
      </div>

      <div className="mt-4 text-sm text-white/44">
        {props.assignee ? `${props.assignee.title} · ${props.assignee.name}` : "Unassigned"}
      </div>
    </div>
  );
}

function SortableBoardCard(props: {
  assignee?: OrgAgent;
  canReorder: boolean;
  issue: BoardIssue;
  onSelect: () => void;
  selected: boolean;
}) {
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    id: props.issue.id,
    disabled: !props.canReorder,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={cn(isDragging && "opacity-40")}
    >
      <BoardCard
        assignee={props.assignee}
        dragging={isDragging}
        dragHandleProps={props.canReorder ? { ...attributes, ...listeners } : undefined}
        issue={props.issue}
        onSelect={props.onSelect}
        selected={props.selected}
        sortable={props.canReorder}
      />
    </div>
  );
}

function LaneColumn(props: {
  activeDragLane: KanbanLane | null;
  agentMap: Map<string, OrgAgent>;
  canReorder: boolean;
  issues: BoardIssue[];
  lane: KanbanLane;
  onIssueSelect: (issueId: string) => void;
  selectedIssueId: string | null;
  title: string;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `${laneDroppablePrefix}${props.lane}`,
    disabled:
      !props.canReorder ||
      (props.activeDragLane !== null && props.activeDragLane !== props.lane),
  });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "flex h-full min-h-0 w-[320px] shrink-0 flex-col rounded-[28px] border border-white/8 bg-[linear-gradient(180deg,rgba(10,15,21,0.92),rgba(6,10,15,0.92))]",
        isOver && props.canReorder && "border-primary/26 bg-primary/[0.05]",
      )}
    >
      <div className="border-b border-white/8 px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-white">{props.title}</div>
          <div className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/46">
            {props.issues.length}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <SortableContext
          items={props.issues.map((issue) => issue.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-3">
            {props.issues.length > 0 ? (
              props.issues.map((issue) => (
                <SortableBoardCard
                  key={issue.id}
                  assignee={
                    issue.assigneeAgentId ? props.agentMap.get(issue.assigneeAgentId) : undefined
                  }
                  canReorder={props.canReorder}
                  issue={issue}
                  onSelect={() => props.onIssueSelect(issue.id)}
                  selected={props.selectedIssueId === issue.id}
                />
              ))
            ) : (
              <div className="rounded-[20px] border border-dashed border-white/10 px-4 py-5 text-sm text-white/34">
                No issues in this lane.
              </div>
            )}
          </div>
        </SortableContext>
      </div>
    </section>
  );
}

function IssueDetailPanel(props: {
  activity: IssueActivityItem[];
  agentMap: Map<string, OrgAgent>;
  dependencies: BoardIssue[];
  error: string | null;
  isLoading: boolean;
  issue: BoardIssue;
  onClose: () => void;
}) {
  const assignee = props.issue.assigneeAgentId
    ? props.agentMap.get(props.issue.assigneeAgentId) ?? null
    : null;

  return (
    <div className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label="Close issue detail"
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={props.onClose}
      />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col border-l border-white/10 bg-[linear-gradient(180deg,rgba(9,13,19,0.98),rgba(5,8,12,0.98))] shadow-[0_24px_80px_rgba(0,0,0,0.42)]">
        <div className="border-b border-white/8 px-5 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">
                {laneLabel(props.issue.lane)}
              </div>
              <h3 className="mt-2 font-display text-3xl tracking-tight text-white">
                {props.issue.title}
              </h3>
            </div>
            <button
              type="button"
              aria-label="Close issue detail"
              onClick={props.onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-white/56 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 text-xs uppercase tracking-[0.18em] text-white/40">
            <span className="rounded-full border border-white/10 px-2.5 py-1">{props.issue.progress}%</span>
            <span className="rounded-full border border-white/10 px-2.5 py-1">
              {props.issue.estimateHours}h estimate
            </span>
            <span className="rounded-full border border-white/10 px-2.5 py-1">
              {formatCurrency(props.issue.spentUsd)}
            </span>
            {props.issue.milestone ? (
              <span className="rounded-full border border-white/10 px-2.5 py-1">Milestone</span>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">Assigned role</div>
              <div className="text-sm leading-7 text-white/68">
                {assignee ? (
                  <>
                    <div className="text-white">{assignee.title}</div>
                    <div className="text-white/52">{assignee.name}</div>
                  </>
                ) : (
                  "Unassigned"
                )}
              </div>
            </section>

            <section className="space-y-3">
              <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">Work brief</div>
              <p className="text-sm leading-7 text-white/68">{props.issue.summary}</p>
            </section>

            {props.dependencies.length > 0 ? (
              <section className="space-y-3">
                <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">
                  Dependencies
                </div>
                <div className="space-y-2">
                  {props.dependencies.map((dependency) => (
                    <div
                      key={dependency.id}
                      className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-3"
                    >
                      <div className="text-sm text-white">{dependency.title}</div>
                      <div className="mt-1 text-xs uppercase tracking-[0.18em] text-white/34">
                        {laneLabel(dependency.lane)}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="space-y-3">
              <div className="text-[11px] uppercase tracking-[0.22em] text-white/36">
                Agent notes
              </div>

              {props.error ? (
                <div className="rounded-[18px] border border-rose-400/20 bg-rose-400/[0.08] px-4 py-4 text-sm text-rose-100">
                  {props.error}
                </div>
              ) : null}

              {props.isLoading ? (
                <div className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-5 text-sm text-white/46">
                  Loading issue activity...
                </div>
              ) : props.activity.length > 0 ? (
                <div className="space-y-3">
                  {props.activity.map((item) => {
                    const author = item.agentId ? props.agentMap.get(item.agentId) ?? null : null;

                    return (
                      <div
                        key={item.id}
                        className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-medium text-white">{item.title}</div>
                            <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/34">
                              {activityLabel(item.kind)}
                              {author ? ` · ${author.title}` : ""}
                            </div>
                          </div>
                          <div className="text-xs text-white/34">{formatDateTime(item.createdAt)}</div>
                        </div>
                        <p className="mt-3 text-sm leading-7 text-white/64">{item.body}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-[18px] border border-white/8 bg-white/[0.03] px-4 py-5 text-sm text-white/46">
                  No agent updates are logged for this card yet.
                </div>
              )}
            </section>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function BoardView(props: {
  agentMap: Map<string, OrgAgent>;
  blockedIssueCount: number;
  boardFilter: string;
  busyAction: BusyAction;
  companyId: string;
  doneIssueCount: number;
  issues: BoardIssue[];
  milestoneIssueCount: number;
  onBoardFilterChange: (value: string) => void;
  onIssueMove: (issueId: string, lane: KanbanLane, position: number) => void;
  onIssueSelect: (issueId: string) => void;
  onCloseIssue: () => void;
  onRunGoal: () => void;
  runDisabled: boolean;
  runLabel: string;
  selectedIssueId: string | null;
  totalIssues: number;
}) {
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const [draftIssues, setDraftIssues] = useState<BoardIssue[]>(props.issues);
  const [selectedIssueActivity, setSelectedIssueActivity] = useState<IssueActivityItem[]>([]);
  const [isIssueActivityLoading, setIsIssueActivityLoading] = useState(false);
  const [issueActivityError, setIssueActivityError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const isSyncingBoard = props.busyAction === "board";
  const hasFilter = props.boardFilter.trim().length > 0;
  const canReorder = !hasFilter && !isSyncingBoard;

  const displayIssues = activeIssueId ? draftIssues : props.issues;
  const visibleIssues = filterIssues(displayIssues, props.agentMap, props.boardFilter);
  const activeIssue =
    (activeIssueId
      ? displayIssues.find((issue) => issue.id === activeIssueId) ??
        props.issues.find((issue) => issue.id === activeIssueId)
      : null) ?? null;
  const selectedIssue =
    props.selectedIssueId
      ? props.issues.find((issue) => issue.id === props.selectedIssueId) ?? null
      : null;
  const dependencyMap = new Map(props.issues.map((issue) => [issue.id, issue]));
  const selectedDependencies = selectedIssue
    ? selectedIssue.blockedByIds
        .map((dependencyId) => dependencyMap.get(dependencyId))
        .filter((dependency): dependency is BoardIssue => Boolean(dependency))
    : [];

  useEffect(() => {
    if (!props.selectedIssueId) {
      return;
    }

    let cancelled = false;

    void api
      .getIssueActivity(props.companyId, props.selectedIssueId)
      .then((activity) => {
        if (cancelled) {
          return;
        }

        setSelectedIssueActivity(activity);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setIssueActivityError(
          error instanceof Error ? error.message : "Unable to load issue activity.",
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsIssueActivityLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [props.companyId, props.selectedIssueId]);

  function handleDragStart(event: DragStartEvent) {
    if (!canReorder) {
      return;
    }

    setDraftIssues(props.issues);
    setActiveIssueId(String(event.active.id));
  }

  function handleDragOver(event: DragOverEvent) {
    if (!canReorder || !event.over) {
      return;
    }

    const activeId = String(event.active.id);
    const overId = String(event.over.id);

    setDraftIssues((current) => {
      const currentPlacement = getIssuePlacement(current, activeId);
      const nextPlacement = currentPlacement
        ? getReorderTarget(current, activeId, overId, currentPlacement.lane)
        : null;

      if (!currentPlacement || !nextPlacement) {
        return current;
      }

      if (
        currentPlacement.lane === nextPlacement.lane &&
        currentPlacement.position === nextPlacement.position
      ) {
        return current;
      }

      return moveBoardIssue(current, activeId, nextPlacement.lane, nextPlacement.position);
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const activeId = String(event.active.id);
    const originalPlacement = getIssuePlacement(props.issues, activeId);
    const nextPlacement = getIssuePlacement(draftIssues, activeId);

    setActiveIssueId(null);

    if (!canReorder || !event.over || !originalPlacement || !nextPlacement) {
      setDraftIssues(props.issues);
      return;
    }

    if (originalPlacement.lane !== nextPlacement.lane) {
      setDraftIssues(props.issues);
      return;
    }

    if (
      originalPlacement.lane === nextPlacement.lane &&
      originalPlacement.position === nextPlacement.position
    ) {
      setDraftIssues(props.issues);
      return;
    }

    props.onIssueMove(activeId, nextPlacement.lane, nextPlacement.position);
  }

  function handleIssueSelect(issueId: string) {
    props.onIssueSelect(issueId);
    setSelectedIssueActivity([]);
    setIssueActivityError(null);
    setIsIssueActivityLoading(false);
  }

  function handleIssueClose() {
    props.onCloseIssue();
    setSelectedIssueActivity([]);
    setIssueActivityError(null);
    setIsIssueActivityLoading(false);
  }

  return (
    <>
      <div className="flex min-h-[calc(100dvh-7rem)] flex-col gap-5 lg:h-[calc(100dvh-2rem)] lg:min-h-0">
        <PageHeader
          eyebrow="Board"
          title="Execution board"
          description="Drag cards to reprioritize within a lane. Use Advance Cycle to run agents and move work between execution states."
          actions={
            <Button disabled={props.runDisabled} onClick={props.onRunGoal}>
              {props.runLabel}
              <ArrowRight className="h-4 w-4" />
            </Button>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-white/46">
            <span>{props.totalIssues} total</span>
            <span className="h-1 w-1 rounded-full bg-white/12" />
            <span>{props.blockedIssueCount} blocked</span>
            <span className="h-1 w-1 rounded-full bg-white/12" />
            <span>{props.milestoneIssueCount} milestones</span>
            <span className="h-1 w-1 rounded-full bg-white/12" />
            <span>{props.doneIssueCount} done</span>
          </div>
          <div className="flex w-full max-w-[420px] items-center gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/28" />
              <Input
                value={props.boardFilter}
                onChange={(event) => props.onBoardFilterChange(event.target.value)}
                placeholder="Filter work, assignee, or summary"
                className="border-white/10 bg-white/[0.03] pl-10 text-white placeholder:text-white/24"
              />
            </div>
          </div>
        </div>

        {hasFilter ? (
          <div className="flex items-center gap-2 text-sm text-white/42">
            <Target className="h-4 w-4 text-primary" />
            Clear the filter to reprioritize cards within their current lane.
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm text-white/42">
            <span>Drag only changes priority inside a lane.</span>
            <span className="h-1 w-1 rounded-full bg-white/12" />
            <span>Advance Cycle is what actually runs work and changes state.</span>
          </div>
        )}

        <div className="min-h-0 flex-1">
          <DndContext
            collisionDetection={closestCorners}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            onDragStart={handleDragStart}
            sensors={sensors}
          >
            <div className="h-full overflow-x-auto pb-3">
              <div className="flex h-full min-h-[560px] min-w-max gap-4">
                {laneMeta.map((lane) => (
                  <LaneColumn
                    key={lane.id}
                    activeDragLane={activeIssue?.lane ?? null}
                    agentMap={props.agentMap}
                    canReorder={canReorder}
                    issues={visibleIssues.filter((issue) => issue.lane === lane.id)}
                    lane={lane.id}
                    onIssueSelect={handleIssueSelect}
                    selectedIssueId={props.selectedIssueId}
                    title={lane.label}
                  />
                ))}
              </div>
            </div>
            <DragOverlay dropAnimation={null}>
              {activeIssue ? (
                <div className="w-[320px] rotate-[1.5deg]">
                  <BoardCard
                    assignee={
                      activeIssue.assigneeAgentId
                        ? props.agentMap.get(activeIssue.assigneeAgentId)
                        : undefined
                    }
                    dragging
                    issue={activeIssue}
                    sortable
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>

        {props.totalIssues === 0 ? (
          <EmptyState
            title="No workstreams yet"
            body="Create an objective first. The squad will break it into lane-based work here."
          />
        ) : null}
      </div>

      {selectedIssue ? (
        <IssueDetailPanel
          activity={selectedIssueActivity}
          agentMap={props.agentMap}
          dependencies={selectedDependencies}
          error={issueActivityError}
          isLoading={isIssueActivityLoading}
          issue={selectedIssue}
          onClose={handleIssueClose}
        />
      ) : null}
    </>
  );
}
