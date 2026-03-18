import type { ReactNode } from "react";
import type { BoardIssue, InboxItem, OrgAgent } from "@squadron/shared";
import { Badge } from "@/components/ui/badge";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { insetPanelClassName } from "./config";
import { issueStatusClasses } from "./utils";

export function ProgressBar(props: { progress: number }) {
  return (
    <div className="h-2 rounded-full bg-border/80">
      <div
        className="h-2 rounded-full bg-gradient-to-r from-primary via-teal-400 to-amber-300 transition-all duration-500"
        style={{ width: `${props.progress}%` }}
      />
    </div>
  );
}

export function PageHeader(props: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 border-b border-white/8 pb-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-2">
        <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">
          {props.eyebrow}
        </div>
        <div>
          <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
            {props.title}
          </h2>
          <p className="mt-3 text-sm leading-7 text-white/68">
            {props.description}
          </p>
        </div>
      </div>
      {props.actions ? (
        <div className="flex flex-wrap items-center gap-3">{props.actions}</div>
      ) : null}
    </div>
  );
}

export function RailSummaryCard(props: { hint: string; label: string; value: string }) {
  return (
    <div className={cn(insetPanelClassName, "p-4")}>
      <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
        {props.label}
      </div>
      <div className="mt-3 text-lg font-medium capitalize text-white">{props.value}</div>
      <div className="mt-2 text-sm text-muted-foreground">{props.hint}</div>
    </div>
  );
}

export function StatTile(props: {
  icon: ReactNode;
  hint: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[24px] border border-white/8 bg-white/[0.03] p-4">
      <div className="flex items-center gap-3 text-sm text-white/72">
        <div className="text-primary">{props.icon}</div>
        <span>{props.label}</span>
      </div>
      <div className="mt-4 text-2xl font-display text-white">{props.value}</div>
      <div className="mt-2 text-sm text-white/52">{props.hint}</div>
    </div>
  );
}

export function EmptyState(props: { body: string; title: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-white/10 bg-black/15 p-6 text-sm">
      <div className="text-lg font-medium text-white">{props.title}</div>
      <p className="mt-2 max-w-2xl leading-6 text-muted-foreground">{props.body}</p>
    </div>
  );
}

export function CompactIssueRow(props: { issue: BoardIssue }) {
  return (
    <div className={cn(insetPanelClassName, "p-4")}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-base font-medium text-white">{props.issue.title}</div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{props.issue.summary}</p>
        </div>
        <Badge className={cn("capitalize", issueStatusClasses(props.issue.lane))}>
          {props.issue.lane.replace("_", " ")}
        </Badge>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Badge variant="outline" className="capitalize">
          {props.issue.priority}
        </Badge>
        <Badge variant="outline">{props.issue.estimateHours}h estimate</Badge>
        {props.issue.milestone ? <Badge>Milestone</Badge> : null}
        {props.issue.blockedByIds.length > 0 ? (
          <Badge variant="outline">{props.issue.blockedByIds.length} dependencies</Badge>
        ) : null}
      </div>
    </div>
  );
}

export function CompactInboxRow(props: { item: InboxItem }) {
  return (
    <div className={cn(insetPanelClassName, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
            {props.item.kind}
          </div>
          <div className="text-base font-medium text-white">{props.item.subject}</div>
        </div>
        <Badge variant="outline" className="capitalize">
          {props.item.status}
        </Badge>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{props.item.body}</p>
      <div className="mt-4 text-xs uppercase tracking-[0.18em] text-muted-foreground">
        {formatDateTime(props.item.createdAt)}
      </div>
    </div>
  );
}

export function IssueCard(props: { assignee?: OrgAgent; issue: BoardIssue }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-black/20 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="text-base font-medium text-white">{props.issue.title}</div>
          <div className="text-sm leading-6 text-muted-foreground">{props.issue.summary}</div>
        </div>
        <Badge variant="outline" className="capitalize">
          {props.issue.priority}
        </Badge>
      </div>
      <div className="mt-4 space-y-3">
        <ProgressBar progress={props.issue.progress} />
        <div className="grid gap-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
          <div>
            {props.assignee ? `${props.assignee.title} · ${props.assignee.name}` : "Unassigned"}
          </div>
          <div>{formatCurrency(props.issue.spentUsd)} spent</div>
          <div>{props.issue.estimateHours}h estimate</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {props.issue.milestone ? <Badge>Milestone</Badge> : null}
          {props.issue.blockedByIds.length > 0 ? (
            <Badge variant="outline">{props.issue.blockedByIds.length} dependencies</Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function MiniMetric(props: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
      <div className="text-xs uppercase tracking-[0.18em] text-white/48">
        {props.label}
      </div>
      <div className="mt-2 text-lg font-medium text-white">{props.value}</div>
    </div>
  );
}
