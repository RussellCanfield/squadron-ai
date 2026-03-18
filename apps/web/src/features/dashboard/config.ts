import {
  governanceModeDescriptions,
  governanceModeLabels,
  type AdapterKind,
  type GovernanceMode,
  type KanbanLane,
} from "@squadron/shared";
import type {
  AgentFormState,
  CompanyFormState,
  FounderFormState,
  GoalFormState,
} from "./types";

export const laneMeta: Array<{ id: KanbanLane; label: string }> = [
  { id: "backlog", label: "Backlog" },
  { id: "planned", label: "Planned" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "blocked", label: "Blocked" },
  { id: "done", label: "Done" },
];

export const adapterLabels: Record<AdapterKind, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  "copilot-cli": "Copilot CLI",
  langchain: "LangChain",
};

export const governanceModeMeta: Array<{
  id: GovernanceMode;
  label: string;
  description: string;
}> = [
  {
    id: "tight-control",
    label: governanceModeLabels["tight-control"],
    description: governanceModeDescriptions["tight-control"],
  },
  {
    id: "milestone-approvals",
    label: governanceModeLabels["milestone-approvals"],
    description: governanceModeDescriptions["milestone-approvals"],
  },
  {
    id: "high-autonomy",
    label: governanceModeLabels["high-autonomy"],
    description: governanceModeDescriptions["high-autonomy"],
  },
];

export const panelClassName = "border-border/70 bg-card/75 shadow-panel backdrop-blur";
export const insetPanelClassName = "rounded-[28px] border border-white/10 bg-black/20";
export const selectClassName =
  "flex h-11 rounded-xl border border-input bg-black/20 px-3 text-sm text-white outline-none transition focus:border-primary";

export const initialCompanyForm: CompanyFormState = {
  name: "",
  tagline: "",
  mission: "",
  governanceMode: "milestone-approvals",
  monthlyBudgetUsd: "10000",
};

export const initialGoalForm: GoalFormState = {
  title: "",
  description: "",
  targetMetric: "",
  budgetCapUsd: "10000",
};

export const initialFounderForm: FounderFormState = {
  name: "",
  title: "CEO",
  department: "Executive",
  roleSummary: "",
  budgetMonthlyUsd: "1800",
  autonomy: "high",
  model: "",
};

export const initialAgentForm: AgentFormState = {
  name: "",
  title: "",
  department: "",
  roleSummary: "",
  reportsToId: "",
  adapterKind: "claude-code",
  budgetMonthlyUsd: "1800",
  autonomy: "balanced",
  model: "",
};
