import type { ReactNode } from "react";
import type { AdapterKind, CreateAgentInput, CreateCompanyInput } from "@squadron/shared";

export type AppView = "command" | "goals" | "board" | "inbox" | "agents" | "squad";
export type OnboardingStep =
  | "welcome"
  | "discovering-adapters"
  | "select-adapter"
  | "adapter-error"
  | "build-company";

export type BusyAction =
  | "company"
  | "goal"
  | "goal-reassign"
  | "goal-draft"
  | "inbox"
  | "board"
  | "agent"
  | "agent-draft"
  | "run"
  | "onboarding-draft"
  | "onboarding-commit"
  | null;

export type NavItem = {
  id: AppView;
  group: "Overview" | "Work" | "Squad";
  label: string;
  description: string;
  icon: ReactNode;
  count?: string;
};

export interface GoalFormState {
  title: string;
  description: string;
  targetMetric: string;
  budgetCapUsd: string;
}

export interface CompanyFormState {
  name: string;
  tagline: string;
  mission: string;
  governanceMode: CreateCompanyInput["governanceMode"];
  monthlyBudgetUsd: string;
}

export interface AgentFormState {
  name: string;
  title: string;
  department: string;
  roleSummary: string;
  reportsToId: string;
  adapterKind: AdapterKind;
  budgetMonthlyUsd: string;
  autonomy: CreateAgentInput["autonomy"];
  model: string;
}

export interface FounderFormState {
  name: string;
  title: string;
  department: string;
  roleSummary: string;
  budgetMonthlyUsd: string;
  autonomy: CreateAgentInput["autonomy"];
  model: string;
}

export type CompanyFormErrors = Partial<Record<keyof CompanyFormState, string>>;
export type FounderFormErrors = Partial<Record<keyof FounderFormState, string>>;
export type GoalFormErrors = Partial<Record<keyof GoalFormState, string>>;

export interface OnboardingValidationResult {
  company: CompanyFormErrors;
  founder: FounderFormErrors;
  isValid: boolean;
}

export interface GoalValidationResult {
  errors: GoalFormErrors;
  isValid: boolean;
}
