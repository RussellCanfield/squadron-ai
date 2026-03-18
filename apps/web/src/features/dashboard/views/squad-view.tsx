import { useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import type {
  AdapterDiscovery,
  AgentRoleDraft,
  DashboardMetrics,
  CompanyProfile,
  OrgAgent,
} from "@squadron/shared";
import { governanceModeDescriptions, governanceModeLabels } from "@squadron/shared";
import { type Edge, MarkerType, Position, ReactFlow, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ArrowRight, CircleHelp, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { adapterLabels, governanceModeMeta, selectClassName } from "../config";
import { EmptyState } from "../dashboard-shared";
import type { AgentFormState, BusyAction, CompanyFormState } from "../types";
import { cn, formatCurrency, formatUsdEstimate } from "@/lib/utils";
import { buildOrgLevels } from "../utils";

const rolePromptExamples = [
  "Frontend engineer",
  "Marketing lead",
  "Customer success",
  "Research analyst",
];

const chartNodeWidth = 196;
const chartNodeHeight = 78;
const chartColumnGap = 240;
const chartRowGap = 136;

function GovernanceHint() {
  return (
    <span className="group relative inline-flex items-center">
      <button
        type="button"
        aria-label="What governance means"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white/34 transition hover:text-white/68 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <CircleHelp className="h-3.5 w-3.5" />
      </button>
      <span className="pointer-events-none absolute left-0 top-full z-20 mt-2 w-[280px] rounded-[18px] border border-white/10 bg-[linear-gradient(180deg,rgba(12,17,24,0.98),rgba(8,12,17,0.98))] px-4 py-3 text-sm leading-6 text-white/70 opacity-0 shadow-[0_18px_60px_rgba(0,0,0,0.35)] transition group-hover:opacity-100 group-focus-within:opacity-100">
        Governance defines when agents can act on their own and when they should stop,
        ask for approval, or escalate a decision to the user.
      </span>
    </span>
  );
}

function buildOrgChartElements(agents: OrgAgent[]) {
  const levels = buildOrgLevels(agents);
  const maxLevelCount = Math.max(...levels.map((level) => level.length), 1);
  const chartWidth = Math.max(chartNodeWidth, maxLevelCount * chartColumnGap);

  const nodes: Node[] = levels.flatMap((level, levelIndex) => {
    const levelWidth = level.length > 1 ? (level.length - 1) * chartColumnGap : 0;
    const startX = (chartWidth - levelWidth) / 2;

    return level.map((agent, index) => {
      const label: ReactNode = (
        <div className="flex h-full w-full flex-col justify-center rounded-[20px] border border-white/10 bg-[linear-gradient(180deg,rgba(11,18,24,0.96),rgba(8,13,18,0.9))] px-4 py-3 text-left shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
          <div className="text-sm font-medium text-white">{agent.title}</div>
          <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/38">
            {agent.name}
          </div>
        </div>
      );

      return {
        id: agent.id,
        position: {
          x: startX + index * chartColumnGap - chartNodeWidth / 2,
          y: levelIndex * chartRowGap,
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        draggable: false,
        selectable: false,
        deletable: false,
        style: {
          width: chartNodeWidth,
          height: chartNodeHeight,
          background: "transparent",
          border: "none",
          padding: 0,
          boxShadow: "none",
        },
        data: { label },
      } satisfies Node;
    });
  });

  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges: Edge[] = agents
    .filter((agent) => agent.reportsToId && nodeIds.has(agent.reportsToId))
    .map((agent) => ({
      id: `${agent.reportsToId}-${agent.id}`,
      source: agent.reportsToId as string,
      target: agent.id,
      type: "smoothstep",
      animated: agent.status === "working",
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 18,
        height: 18,
        color: "rgba(145, 167, 190, 0.28)",
      },
      style: {
        stroke: "rgba(145, 167, 190, 0.28)",
        strokeWidth: 1.4,
      },
    }));

  const chartHeight = Math.min(
    Math.max(levels.length * chartRowGap + chartNodeHeight, 220),
    440,
  );

  return { chartHeight, nodes, edges };
}

function isAgentFormValid(form: AgentFormState, allowedModels: string[]) {
  const trimmedModel = form.model.trim();
  const monthlyBudgetUsd = Number(form.budgetMonthlyUsd);

  return (
    form.name.trim().length >= 2 &&
    form.title.trim().length >= 2 &&
    form.department.trim().length >= 2 &&
    form.roleSummary.trim().length >= 10 &&
    Number.isFinite(monthlyBudgetUsd) &&
    monthlyBudgetUsd > 0 &&
    (allowedModels.length > 0
      ? allowedModels.includes(trimmedModel)
      : trimmedModel.length >= 2)
  );
}

export function SquadView(props: {
  adapters: AdapterDiscovery[];
  agentDraft: AgentRoleDraft | null;
  agentDraftInput: string;
  agentForm: AgentFormState;
  agents: OrgAgent[];
  busyAction: BusyAction;
  company: CompanyProfile;
  metrics: DashboardMetrics;
  onCompanyUpdate: (payload: CompanyFormState) => void;
  onAgentDraftInputChange: (value: string) => void;
  onAgentDraftSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAgentSubmit: (event: FormEvent<HTMLFormElement>) => void;
  setAgentForm: Dispatch<SetStateAction<AgentFormState>>;
}) {
  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [companyForm, setCompanyForm] = useState<CompanyFormState>({
    name: props.company.name,
    tagline: props.company.tagline,
    mission: props.company.mission,
    governanceMode: props.company.governanceMode,
    monthlyBudgetUsd: String(props.company.monthlyBudgetUsd),
  });
  const leadership = props.agents.filter((agent) => !agent.reportsToId);
  const readyAdapters = props.adapters.filter((adapter) => adapter.status === "ready");
  const selectedAdapter =
    props.adapters.find((adapter) => adapter.kind === props.agentForm.adapterKind) ?? null;
  const selectedAdapterModels = selectedAdapter?.models ?? [];
  const isDraftingRole = props.busyAction === "agent-draft";
  const isSavingRole = props.busyAction === "agent";
  const canSaveRole =
    !isDraftingRole &&
    !isSavingRole &&
    isAgentFormValid(props.agentForm, selectedAdapterModels);
  const visibleDraft = !isDraftingRole ? props.agentDraft : null;
  const existingRolePreview = props.agents.slice(0, 6);
  const { chartHeight, edges, nodes } = buildOrgChartElements(props.agents);
  const allocatedBudgetUsd = props.agents.reduce(
    (total, agent) => total + agent.budgetMonthlyUsd,
    0,
  );
  const editableMonthlyBudgetUsd = Number(companyForm.monthlyBudgetUsd);
  const hasValidMonthlyBudget =
    Number.isFinite(editableMonthlyBudgetUsd) && editableMonthlyBudgetUsd > 0;
  const budgetCapUsd = hasValidMonthlyBudget
    ? editableMonthlyBudgetUsd
    : props.company.monthlyBudgetUsd;
  const remainingBudgetUsd = budgetCapUsd - allocatedBudgetUsd - props.metrics.adapterSpendUsd;
  const isOverAllocated = remainingBudgetUsd < 0;
  const canSaveCompany =
    props.busyAction !== "company" &&
    companyForm.name.trim().length >= 2 &&
    companyForm.tagline.trim().length >= 2 &&
    companyForm.mission.trim().length >= 20 &&
    governanceModeMeta.some((mode) => mode.id === companyForm.governanceMode) &&
    hasValidMonthlyBudget;
  const leadLabel =
    leadership.length > 0
      ? leadership
          .slice(0, 2)
          .map((agent) => agent.title)
          .join(", ")
      : "No current leads";

  function handleCompanySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onCompanyUpdate(companyForm);
    setIsEditingCompany(false);
  }

  return (
    <div className="mx-auto max-w-[980px] space-y-6">
      <div className="border-b border-white/8 pb-5">
        <div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">Squad</div>
            <h2 className="mt-2 font-display text-4xl tracking-tight text-white sm:text-5xl">
              {props.company.name}
            </h2>
            <p className="mt-3 text-base text-white/64">{props.company.tagline}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/46">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-3 text-sm"
                onClick={() => {
                  setCompanyForm({
                    name: props.company.name,
                    tagline: props.company.tagline,
                    mission: props.company.mission,
                    governanceMode: props.company.governanceMode,
                    monthlyBudgetUsd: String(props.company.monthlyBudgetUsd),
                  });
                  setIsEditingCompany(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit squad
              </Button>
              <span>{formatCurrency(props.company.monthlyBudgetUsd)}/month</span>
              <span className="h-1 w-1 rounded-full bg-white/14" />
              <span>{formatUsdEstimate(props.metrics.adapterSpendUsd)} AI spend</span>
              <span className="h-1 w-1 rounded-full bg-white/14" />
              <span>{props.agents.length} roles</span>
              <span className="h-1 w-1 rounded-full bg-white/14" />
              <span className="inline-flex items-center gap-1.5">
                <span>{governanceModeLabels[props.company.governanceMode]}</span>
                <GovernanceHint />
              </span>
              <span className="h-1 w-1 rounded-full bg-white/14" />
              <span>{leadLabel}</span>
            </div>
          </div>
        </div>
      </div>

      {existingRolePreview.length > 0 ? (
        <div className="space-y-3">
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/34">
            Existing roles
          </div>
          <div className="flex flex-wrap gap-2">
            {existingRolePreview.map((agent) => (
              <div
                key={agent.id}
                className="rounded-[18px] border border-white/8 bg-white/[0.03] px-3 py-2"
              >
                <div className="text-sm font-medium text-white">{agent.name}</div>
                <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/36">
                  {agent.title}
                </div>
              </div>
            ))}
            {props.agents.length > existingRolePreview.length ? (
              <div className="rounded-[18px] border border-white/8 bg-white/[0.02] px-3 py-2 text-sm text-white/42">
                +{props.agents.length - existingRolePreview.length} more
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {props.agents.length > 0 ? (
        <div className="space-y-3">
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/34">
            Org chart
          </div>
          <div
            className="overflow-hidden rounded-[24px] border border-white/8 bg-[linear-gradient(180deg,rgba(8,12,17,0.84),rgba(5,9,13,0.66))]"
            style={{ height: chartHeight }}
          >
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.45}
              maxZoom={1}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              panOnScroll
              zoomOnScroll={false}
              zoomOnPinch={false}
              zoomOnDoubleClick={false}
              attributionPosition="bottom-left"
              proOptions={{ hideAttribution: true }}
              className="bg-transparent"
            />
          </div>
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="text-[11px] uppercase tracking-[0.24em] text-white/34">
          Available adapters
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-3">
            {props.adapters.map((adapter) => {
              const active = adapter.kind === props.agentForm.adapterKind;

              return (
                <button
                  key={adapter.kind}
                  type="button"
                  className={cn(
                    "min-w-[160px] rounded-[20px] border px-4 py-3 text-left transition",
                    active
                      ? "border-primary/30 bg-primary/[0.08]"
                      : "border-white/8 bg-white/[0.03] hover:border-white/14 hover:bg-white/[0.05]",
                  )}
                  onClick={() =>
                    props.setAgentForm((current) => {
                      const currentModel = current.model.trim();
                      const currentModelIsSupported =
                        adapter.models.length === 0 || adapter.models.includes(currentModel);

                      return {
                        ...current,
                        adapterKind: adapter.kind,
                        model:
                          currentModelIsSupported && currentModel
                            ? currentModel
                            : adapter.defaultModel,
                      };
                    })
                  }
                >
                  <div className="text-sm font-medium text-white">{adapter.label}</div>
                  <div className="mt-2 text-[11px] uppercase tracking-[0.18em] text-white/36">
                    {adapter.defaultModel || "No default model"}
                  </div>
                  <div
                    className={cn(
                      "mt-3 text-[11px] uppercase tracking-[0.18em]",
                      adapter.status === "ready"
                        ? "text-primary"
                        : adapter.status === "partial"
                          ? "text-amber-100"
                          : "text-white/36",
                    )}
                  >
                    {adapter.status}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-6 border-t border-white/8 pt-6">
        <div>
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/38">
            New role
          </div>
          <h3 className="mt-2 font-display text-3xl tracking-tight text-white">
            Create a new agent role
          </h3>
        </div>

        <form className="space-y-4" onSubmit={props.onAgentDraftSubmit}>
          <Textarea
            rows={4}
            value={props.agentDraftInput}
            onChange={(event) => props.onAgentDraftInputChange(event.target.value)}
            placeholder="Frontend engineer focused on growth pages and conversion experiments."
            className="min-h-[132px] rounded-[24px] border-white/10 bg-white/[0.03] px-5 py-4 text-base text-white placeholder:text-white/24 focus:border-primary/70"
            disabled={isDraftingRole || isSavingRole}
          />

          <div className="flex flex-wrap gap-2">
            {rolePromptExamples.map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-white/58 transition hover:border-white/18 hover:text-white"
                onClick={() => props.onAgentDraftInputChange(example)}
              >
                {example}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="submit"
              size="lg"
              disabled={!props.agentDraftInput.trim() || isDraftingRole || readyAdapters.length === 0}
              className="min-w-[190px]"
            >
              {isDraftingRole
                ? "Drafting role..."
                : visibleDraft
                  ? "Redraft role"
                  : "Draft role"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>

        {readyAdapters.length === 0 ? (
          <EmptyState
            title="No ready adapters"
            body="Bring one adapter online to draft roles with AI. You can still fill the editor manually below."
          />
        ) : null}

        {visibleDraft?.assistantSummary ? (
          <p className="text-sm leading-7 text-white/62">{visibleDraft.assistantSummary}</p>
        ) : null}

        {visibleDraft?.warnings.length ? (
          <div className="rounded-[20px] border border-amber-300/18 bg-amber-300/[0.06] px-4 py-4 text-sm leading-7 text-amber-100/88">
            {visibleDraft.warnings.join(" ")}
          </div>
        ) : null}

        {(visibleDraft || readyAdapters.length === 0) ? (
          <form className="space-y-4 border-t border-white/8 pt-6" onSubmit={props.onAgentSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Role title
                </span>
                <Input
                  value={props.agentForm.title}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  placeholder="Role title"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Agent name
                </span>
                <Input
                  value={props.agentForm.name}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Agent name"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Department
                </span>
                <Input
                  value={props.agentForm.department}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      department: event.target.value,
                    }))
                  }
                  placeholder="Department"
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Reports to
                </span>
                <select
                  className={cn(selectClassName, "border-white/10 bg-white/[0.03]")}
                  value={props.agentForm.reportsToId}
                  onChange={(event) =>
                    props.setAgentForm((current) => ({
                      ...current,
                      reportsToId: event.target.value,
                    }))
                  }
                >
                  <option value="">Top-level role</option>
                  {props.agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.title} · {agent.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-2">
              <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                Role summary
              </span>
              <Textarea
                rows={4}
                value={props.agentForm.roleSummary}
                onChange={(event) =>
                  props.setAgentForm((current) => ({
                    ...current,
                    roleSummary: event.target.value,
                  }))
                }
                placeholder="Describe the mandate for this role."
                className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Adapter
                </span>
                <select
                  className={cn(selectClassName, "border-white/10 bg-white/[0.03]")}
                  value={props.agentForm.adapterKind}
                  onChange={(event) =>
                    props.setAgentForm((current) => {
                      const nextKind = event.target.value as AgentFormState["adapterKind"];
                      const nextAdapter =
                        props.adapters.find((adapter) => adapter.kind === nextKind) ?? null;
                      const currentModel = current.model.trim();
                      const currentModelIsSupported =
                        !nextAdapter ||
                        nextAdapter.models.length === 0 ||
                        nextAdapter.models.includes(currentModel);

                      return {
                        ...current,
                        adapterKind: nextKind,
                        model:
                          currentModelIsSupported && currentModel
                            ? currentModel
                            : nextAdapter?.defaultModel ?? "",
                      };
                    })
                  }
                >
                  {Object.entries(adapterLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Model
                </span>
                {selectedAdapterModels.length > 0 ? (
                  <select
                    className={cn(selectClassName, "border-white/10 bg-white/[0.03]")}
                    value={props.agentForm.model}
                    onChange={(event) =>
                      props.setAgentForm((current) => ({
                        ...current,
                        model: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select model</option>
                    {selectedAdapterModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    value={props.agentForm.model}
                    onChange={(event) =>
                      props.setAgentForm((current) => ({
                        ...current,
                        model: event.target.value,
                      }))
                    }
                    placeholder="Model"
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                  />
                )}
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Autonomy
                </span>
                <select
                  className={cn(selectClassName, "border-white/10 bg-white/[0.03]")}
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
              </label>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Monthly budget
                </span>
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
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="secondary" disabled={!canSaveRole}>
                {isSavingRole ? "Saving role..." : "Save role"}
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      {isEditingCompany ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-[720px] rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,16,23,0.96),rgba(7,11,16,0.94))] p-6 shadow-[0_24px_120px_rgba(0,0,0,0.42)]">
            <div className="flex items-start justify-between gap-4 border-b border-white/8 pb-5">
              <div>
                <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">
                  Edit squad
                </div>
                <h3 className="mt-2 font-display text-3xl tracking-tight text-white">
                  Update squad settings
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                aria-label="Close edit squad modal"
                className="h-9 w-9 rounded-full p-0"
                onClick={() => setIsEditingCompany(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form className="mt-6 space-y-4" onSubmit={handleCompanySubmit}>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                    Budget cap
                  </div>
                  <div className="mt-2 text-lg text-white">
                    {hasValidMonthlyBudget ? formatCurrency(editableMonthlyBudgetUsd) : "Enter budget"}
                  </div>
                </div>
                <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                    Allocated to roles
                  </div>
                  <div className="mt-2 text-lg text-white">
                    {formatCurrency(allocatedBudgetUsd)}
                  </div>
                </div>
                <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                    AI spend
                  </div>
                  <div className="mt-2 text-lg text-white">
                    {formatUsdEstimate(props.metrics.adapterSpendUsd)}
                  </div>
                  <div className="mt-1 text-xs leading-6 text-white/36">
                    {props.metrics.adapterTokens.toLocaleString()} estimated tokens this month
                  </div>
                </div>
                <div className="rounded-[20px] border border-white/8 bg-white/[0.03] px-4 py-4">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                    Remaining
                  </div>
                  <div
                    className={cn(
                      "mt-2 text-lg",
                      isOverAllocated ? "text-rose-200" : "text-white",
                    )}
                  >
                    {formatCurrency(Math.abs(remainingBudgetUsd))}
                    {isOverAllocated ? " over" : ""}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block space-y-2">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                    Squad name
                  </span>
                  <Input
                    value={companyForm.name}
                    onChange={(event) =>
                      setCompanyForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                    Tagline
                  </span>
                  <Input
                    value={companyForm.tagline}
                    onChange={(event) =>
                      setCompanyForm((current) => ({
                        ...current,
                        tagline: event.target.value,
                      }))
                    }
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block space-y-2">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                    Monthly budget
                  </span>
                  <Input
                    type="number"
                    min="1"
                    step="100"
                    value={companyForm.monthlyBudgetUsd}
                    onChange={(event) =>
                      setCompanyForm((current) => ({
                        ...current,
                        monthlyBudgetUsd: event.target.value,
                      }))
                    }
                    className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                  />
                  <div className="text-xs leading-6 text-white/42">
                    Overall monthly operating budget for this squad.
                  </div>
                  {!hasValidMonthlyBudget ? (
                    <div className="text-xs text-rose-200">
                      Enter a valid monthly budget.
                    </div>
                  ) : null}
                  {hasValidMonthlyBudget && isOverAllocated ? (
                    <div className="text-xs text-amber-100">
                      Current role budgets and AI spend exceed this cap by{" "}
                      {formatCurrency(Math.abs(remainingBudgetUsd))} this month.
                    </div>
                  ) : null}
                </label>

                <label className="block space-y-2">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                    Governance
                  </span>
                  <select
                    className={cn(selectClassName, "border-white/10 bg-white/[0.03]")}
                    value={companyForm.governanceMode}
                    onChange={(event) =>
                      setCompanyForm((current) => ({
                        ...current,
                        governanceMode: event.target.value as CompanyFormState["governanceMode"],
                      }))
                    }
                  >
                    {governanceModeMeta.map((mode) => (
                      <option key={mode.id} value={mode.id}>
                        {mode.label}
                      </option>
                    ))}
                  </select>
                  <div className="text-xs leading-6 text-white/42">
                    {governanceModeDescriptions[companyForm.governanceMode]}
                  </div>
                </label>
              </div>

              <label className="block space-y-2">
                <span className="text-[11px] uppercase tracking-[0.22em] text-white/38">
                  Mission
                </span>
                <Textarea
                  rows={5}
                  value={companyForm.mission}
                  onChange={(event) =>
                    setCompanyForm((current) => ({
                      ...current,
                      mission: event.target.value,
                    }))
                  }
                  className="border-white/10 bg-white/[0.03] text-white placeholder:text-white/24"
                />
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="ghost" onClick={() => setIsEditingCompany(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!canSaveCompany}>
                  {props.busyAction === "company" ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
