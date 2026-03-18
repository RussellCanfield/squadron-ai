import type {
  AdapterDiscovery,
  AgentRoleDraft,
  CommitCompanyOnboardingInput,
  CompanyOnboardingDraft,
  CompanyProfile,
  CompanySummary,
  CreateAgentInput,
  CreateAgentDraftInput,
  CreateCompanyInput,
  CreateCompanyDraftInput,
  CreateGoalInput,
  CreateGoalDraftInput,
  DashboardData,
  DashboardUpdatedEvent,
  GoalPlanDraft,
  IssueActivityItem,
  OnboardingCommitResult,
  RespondToInboxReviewInput,
  UpdateIssuePlacementInput,
} from "@squadron/shared";

const apiBase = import.meta.env.VITE_API_URL ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    const errorBody = (await response
      .json()
      .catch(() => ({ error: "Request failed" }))) as {
      error?: string;
      message?: string;
    };

    throw new Error(errorBody.message ?? errorBody.error ?? "Request failed");
  }

  return response.json() as Promise<T>;
}

export const api = {
  getAdapters() {
    return request<AdapterDiscovery[]>("/api/adapters");
  },
  getCompanies() {
    return request<CompanySummary[]>("/api/companies");
  },
  createCompany(payload: CreateCompanyInput) {
    return request<CompanyProfile>("/api/companies", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateCompany(companyId: string, payload: CreateCompanyInput) {
    return request<DashboardData>(`/api/companies/${companyId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  generateCompanyDraft(payload: CreateCompanyDraftInput) {
    return request<CompanyOnboardingDraft>("/api/onboarding/company-draft", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  commitCompanyOnboarding(payload: CommitCompanyOnboardingInput) {
    return request<OnboardingCommitResult>("/api/onboarding/company-commit", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getDashboard(companyId: string) {
    return request<DashboardData>(`/api/companies/${companyId}/dashboard`);
  },
  getIssueActivity(companyId: string, issueId: string) {
    return request<IssueActivityItem[]>(`/api/companies/${companyId}/issues/${issueId}/activity`);
  },
  createGoal(companyId: string, payload: CreateGoalInput) {
    return request<DashboardData>(`/api/companies/${companyId}/goals`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  generateGoalDraft(companyId: string, payload: CreateGoalDraftInput) {
    return request<GoalPlanDraft>(`/api/companies/${companyId}/goal-draft`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  createAgent(companyId: string, payload: CreateAgentInput) {
    return request<DashboardData>(`/api/companies/${companyId}/agents`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  generateAgentDraft(companyId: string, payload: CreateAgentDraftInput) {
    return request<AgentRoleDraft>(`/api/companies/${companyId}/agent-draft`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  runGoal(companyId: string, goalId: string) {
    return request<DashboardData>(`/api/companies/${companyId}/goals/${goalId}/run`, {
      method: "POST",
    });
  },
  reassignGoal(companyId: string, goalId: string) {
    return request<DashboardData>(`/api/companies/${companyId}/goals/${goalId}/reassign`, {
      method: "POST",
    });
  },
  updateIssuePlacement(
    companyId: string,
    issueId: string,
    payload: UpdateIssuePlacementInput,
  ) {
    return request<DashboardData>(`/api/companies/${companyId}/issues/${issueId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  closeInboxItem(companyId: string, inboxId: string) {
    return request<DashboardData>(`/api/companies/${companyId}/inbox/${inboxId}/close`, {
      method: "POST",
    });
  },
  respondToInboxReview(
    companyId: string,
    inboxId: string,
    payload: RespondToInboxReviewInput,
  ) {
    return request<DashboardData>(`/api/companies/${companyId}/inbox/${inboxId}/respond`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  openDashboardStream(
    companyId: string,
    handlers: {
      onDashboardUpdated: (event: DashboardUpdatedEvent) => void;
      onError?: () => void;
    },
  ) {
    if (typeof window === "undefined") {
      return null;
    }

    const eventSource = new EventSource(`${apiBase}/api/companies/${companyId}/events`);

    eventSource.addEventListener("dashboard.updated", (event) => {
      const message = JSON.parse((event as MessageEvent<string>).data) as DashboardUpdatedEvent;
      handlers.onDashboardUpdated(message);
    });
    eventSource.addEventListener("error", () => {
      handlers.onError?.();
    });

    return eventSource;
  },
};
