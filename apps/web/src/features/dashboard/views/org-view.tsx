import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { OrgAgent } from "@squadron/shared";
import { Banknote, Bot, Gauge, GitBranch, Layers3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatCurrency } from "@/lib/utils";
import {
  adapterLabels,
  insetPanelClassName,
  panelClassName,
  selectClassName,
} from "../config";
import { PageHeader, ProgressBar, StatTile } from "../dashboard-shared";
import type { AgentFormState, BusyAction } from "../types";
import { agentStatusClasses } from "../utils";

export function OrgView(props: {
  agentForm: AgentFormState;
  agentMap: Map<string, OrgAgent>;
  agents: OrgAgent[];
  busyAction: BusyAction;
  monthlyBudgetUsd: number;
  onAgentSubmit: (event: FormEvent<HTMLFormElement>) => void;
  orgLevels: OrgAgent[][];
  setAgentForm: Dispatch<SetStateAction<AgentFormState>>;
}) {
  const topLevelRoles = props.agents.filter((agent) => !agent.reportsToId);
  const departmentCounts = Array.from(
    props.agents.reduce((counts, agent) => {
      counts.set(agent.department, (counts.get(agent.department) ?? 0) + 1);
      return counts;
    }, new Map<string, number>()),
  ).sort((left, right) => right[1] - left[1]);
  const adapterCounts = Array.from(
    props.agents.reduce((counts, agent) => {
      counts.set(agent.adapterKind, (counts.get(agent.adapterKind) ?? 0) + 1);
      return counts;
    }, new Map<AgentFormState["adapterKind"], number>()),
  ).sort((left, right) => right[1] - left[1]);
  const dominantAdapterLabel = adapterCounts[0]
    ? adapterLabels[adapterCounts[0][0]]
    : "None";

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Org"
        title="Design the AI company, then wire it to runtimes."
        description="Create roles, assign reporting lines, and keep the org model separate from the underlying provider or CLI."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={<GitBranch className="h-4 w-4" />}
          label="Roles"
          value={String(props.agents.length)}
          hint={`${topLevelRoles.length} top-level leaders`}
        />
        <StatTile
          icon={<Banknote className="h-4 w-4" />}
          label="Allocated"
          value={formatCurrency(
            props.agents.reduce((total, agent) => total + agent.budgetMonthlyUsd, 0),
          )}
          hint={`${formatCurrency(props.monthlyBudgetUsd)} monthly company budget`}
        />
        <StatTile
          icon={<Bot className="h-4 w-4" />}
          label="Adapters in org"
          value={String(new Set(props.agents.map((agent) => agent.adapterKind)).size)}
          hint="Distinct runtime types in use"
        />
        <StatTile
          icon={<Gauge className="h-4 w-4" />}
          label="Active tasks"
          value={String(props.agents.reduce((total, agent) => total + agent.activeTasks, 0))}
          hint="Assigned across all roles"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.94fr,1.06fr]">
        <Card className={panelClassName}>
          <CardHeader>
            <CardTitle className="font-display text-xl text-white">Add a role</CardTitle>
            <CardDescription>
              Separate the business role from the runtime it executes on.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={props.onAgentSubmit}>
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  value={props.agentForm.name}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Agent name"
                />
                <Input
                  value={props.agentForm.title}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  placeholder="Role title"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  value={props.agentForm.department}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      department: event.target.value,
                    }))
                  }
                  placeholder="Department"
                />
                <select
                  className={selectClassName}
                  value={props.agentForm.reportsToId}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      reportsToId: event.target.value,
                    }))
                  }
                >
                  <option value="">No manager</option>
                  {props.agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.title} · {agent.name}
                    </option>
                  ))}
                </select>
              </div>
              <Textarea
                rows={3}
                value={props.agentForm.roleSummary}
                onChange={(event) =>
                  props.setAgentForm((current) => ({
                    ...current,
                    roleSummary: event.target.value,
                  }))
                }
                placeholder="Describe the role mandate."
              />
              <div className="grid gap-4 md:grid-cols-2">
                <select
                  className={selectClassName}
                  value={props.agentForm.adapterKind}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      adapterKind: event.target.value as AgentFormState["adapterKind"],
                    }))
                  }
                >
                  {Object.entries(adapterLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  className={selectClassName}
                  value={props.agentForm.autonomy}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      autonomy: event.target.value as AgentFormState["autonomy"],
                    }))
                  }
                >
                  <option value="review-required">Review Required</option>
                  <option value="balanced">Balanced</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Input
                  type="number"
                  min="100"
                  step="100"
                  value={props.agentForm.budgetMonthlyUsd}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      budgetMonthlyUsd: event.target.value,
                    }))
                  }
                  placeholder="1800"
                />
                <Input
                  value={props.agentForm.model}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  placeholder="Runtime or model"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={props.busyAction === "agent"}>
                {props.busyAction === "agent" ? "Adding role..." : "Add Agent Role"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className={panelClassName}>
          <CardHeader>
            <CardTitle className="font-display text-xl text-white">Operating model</CardTitle>
            <CardDescription>
              A quick read on how the current org is shaped.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className={cn(insetPanelClassName, "p-4")}>
              <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
                Leadership layer
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {topLevelRoles.map((agent) => (
                  <Badge key={agent.id} variant="outline">
                    {agent.title}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <StatTile
                icon={<Bot className="h-4 w-4" />}
                label="Most common runtime"
                value={dominantAdapterLabel}
                hint="Adapter used by the largest share of roles"
              />
              <StatTile
                icon={<Layers3 className="h-4 w-4" />}
                label="Departments"
                value={String(departmentCounts.length)}
                hint="Distinct teams represented in the org"
              />
            </div>
            <div className={cn(insetPanelClassName, "p-4")}>
              <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
                Department spread
              </div>
              <div className="mt-3 space-y-3">
                {departmentCounts.map(([department, count]) => (
                  <div
                    key={department}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="text-white">{department}</span>
                    <span className="text-muted-foreground">{count} roles</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className={panelClassName}>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="font-display text-xl text-white">Org chart</CardTitle>
            <CardDescription>
              Reporting layers and the roles assigned to each level.
            </CardDescription>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <GitBranch className="h-3.5 w-3.5" />
            {props.agents.length} roles
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {props.orgLevels.map((level, index) => (
            <div key={`org-level-${index}`} className="space-y-3">
              <div className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
                Layer {index + 1}
              </div>
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {level.map((agent) => (
                  <div key={agent.id} className={cn(insetPanelClassName, "p-4")}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-lg font-medium text-white">{agent.title}</div>
                        <div className="text-sm text-muted-foreground">{agent.name}</div>
                      </div>
                      <Badge className={cn("capitalize", agentStatusClasses(agent.status))}>
                        {agent.status}
                      </Badge>
                    </div>
                    <div className="mt-4 space-y-3 text-sm text-muted-foreground">
                      <div>{agent.roleSummary}</div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline">{adapterLabels[agent.adapterKind]}</Badge>
                        <Badge variant="outline">{agent.model}</Badge>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground/80">
                            Budget
                          </div>
                          <div className="text-white">
                            {formatCurrency(agent.budgetMonthlyUsd)}/mo
                          </div>
                        </div>
                        <div>
                          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground/80">
                            Reports To
                          </div>
                          <div className="text-white">
                            {agent.reportsToId
                              ? props.agentMap.get(agent.reportsToId)?.title ?? "Unknown"
                              : "Top level"}
                          </div>
                        </div>
                      </div>
                      <ProgressBar progress={agent.progress} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
