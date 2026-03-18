import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type {
  AdapterDiscovery,
  AdapterKind,
  AgentRoleDraft,
  KanbanLane,
  CompanyOnboardingDraft,
  CompanySummary,
  CreateAgentInput,
  CreateGoalInput,
  DashboardData,
  GoalPlanDraft,
  OnboardingChatMessage,
} from "@squadron/shared";
import { Bot, GitBranch, Layers3, Mail, Target, Workflow } from "lucide-react";
import squadronBackground from "@/assets/squadron-bg.webp";
import { Card, CardContent } from "@/components/ui/card";
import {
  initialAgentForm,
  initialCompanyForm,
  initialFounderForm,
  initialGoalForm,
  panelClassName,
} from "@/features/dashboard/config";
import { AppShellNav } from "@/features/dashboard/dashboard-shell-nav";
import {
  AgentsView,
  BoardView,
  CommandDeckView,
  CompanyCreationView,
  GoalsView,
  InboxView,
  SquadView,
} from "@/features/dashboard/dashboard-views";
import { validateGoalForm } from "@/features/dashboard/goal-validation";
import { validateOnboardingForms } from "@/features/dashboard/onboarding-validation";
import type {
  AgentFormState,
  AppView,
  BusyAction,
  CompanyFormState,
  FounderFormState,
  GoalFormState,
  NavItem,
  OnboardingStep,
} from "@/features/dashboard/types";
import { buildDashboardUrl, readDashboardUrlState } from "@/features/dashboard/url-state";
import { moveBoardIssue, sortIssuesByUrgency } from "@/features/dashboard/utils";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const selectedCompanyStorageKey = "squadron:selected-company-id";

function AppBackground() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 bg-[#04070b]" />
      <div
        className="pointer-events-none fixed inset-0 bg-cover bg-center opacity-[0.16]"
        style={{ backgroundImage: `url(${squadronBackground})` }}
      />
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(180deg,rgba(4,7,11,0.72),rgba(4,7,11,0.9))]" />
    </>
  );
}

function createChatMessage(
  role: OnboardingChatMessage["role"],
  content: string,
): OnboardingChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
  };
}

function buildInitialOnboardingMessages(readyAdapterCount: number, isLoadingAdapters: boolean) {
  if (isLoadingAdapters || readyAdapterCount > 0) {
    return [];
  }

  return [createChatMessage("assistant", "No ready adapters found. Install one and rescan.")];
}

function companyFormFromDraft(draft: CompanyOnboardingDraft["company"]): CompanyFormState {
  return {
    name: draft.name,
    tagline: draft.tagline,
    mission: draft.mission,
    governanceMode: draft.governanceMode,
    monthlyBudgetUsd: String(draft.monthlyBudgetUsd),
  };
}

function goalFormFromDraft(draft: GoalPlanDraft["goal"]): GoalFormState {
  return {
    title: draft.title,
    description: draft.description,
    targetMetric: draft.targetMetric,
    budgetCapUsd: String(draft.budgetCapUsd),
  };
}

function resolveFounderDraftModel(
  draftModel: string,
  modelOptions: string[],
  defaultModel: string,
) {
  const trimmedDraftModel = draftModel.trim();
  const trimmedDefaultModel = defaultModel.trim();

  if (modelOptions.length === 0) {
    return trimmedDraftModel || trimmedDefaultModel;
  }

  if (modelOptions.includes(trimmedDraftModel)) {
    return trimmedDraftModel;
  }

  if (trimmedDefaultModel && modelOptions.includes(trimmedDefaultModel)) {
    return trimmedDefaultModel;
  }

  return modelOptions[0] ?? "";
}

function founderFormFromDraft(
  draft: CompanyOnboardingDraft["founder"],
  modelOptions: string[],
  defaultModel: string,
): FounderFormState {
  return {
    name: draft.name,
    title: draft.title,
    department: draft.department,
    roleSummary: draft.roleSummary,
    budgetMonthlyUsd: String(draft.budgetMonthlyUsd),
    autonomy: draft.autonomy,
    model: resolveFounderDraftModel(draft.model, modelOptions, defaultModel),
  };
}

function agentFormFromDraft(
  draft: AgentRoleDraft["role"],
  adapters: AdapterDiscovery[],
): AgentFormState {
  const adapter = adapters.find((item) => item.kind === draft.adapterKind) ?? null;

  return {
    name: draft.name,
    title: draft.title,
    department: draft.department,
    roleSummary: draft.roleSummary,
    reportsToId: draft.reportsToId ?? "",
    adapterKind: draft.adapterKind,
    budgetMonthlyUsd: String(draft.budgetMonthlyUsd),
    autonomy: draft.autonomy,
    model: resolveFounderDraftModel(
      draft.model,
      adapter?.models ?? [],
      adapter?.defaultModel ?? "",
    ),
  };
}

function buildDraftReadyMessage(draft: CompanyOnboardingDraft) {
  const companyName = draft.company.name.trim();

  if (companyName.length >= 2) {
    return `Draft ready for ${companyName}.`;
  }

  return "Draft ready. Review the squad.";
}

function selectGoalDraftAdapter(
  adapters: AdapterDiscovery[],
  agents: DashboardData["agents"],
) {
  const readyAdapters = adapters.filter((adapter) => adapter.status === "ready");
  if (readyAdapters.length === 0) {
    return null;
  }

  const leadership = agents.filter((agent) => !agent.reportsToId);

  for (const lead of leadership) {
    const matched = readyAdapters.find((adapter) => adapter.kind === lead.adapterKind);
    if (matched) {
      return matched;
    }
  }

  return readyAdapters[0] ?? null;
}

function resolveAdapterWizardStep(adapters: AdapterDiscovery[]): OnboardingStep {
  return adapters.some((adapter) => adapter.status === "ready")
    ? "select-adapter"
    : "adapter-error";
}

function resolveSelectedCompanyId(
  nextCompanies: CompanySummary[],
  preferredCompanyId?: string | null,
) {
  const storedCompanyId =
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(selectedCompanyStorageKey);

  return (
    nextCompanies.find((company) => company.id === preferredCompanyId)?.id ??
    nextCompanies.find((company) => company.id === storedCompanyId)?.id ??
    nextCompanies[0]?.id ??
    null
  );
}

function App() {
  const [companies, setCompanies] = useState<CompanySummary[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(
    () => readDashboardUrlState().agentId,
  );
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(
    () => readDashboardUrlState().issueId,
  );
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [companyForm, setCompanyForm] = useState<CompanyFormState>(initialCompanyForm);
  const [goalForm, setGoalForm] = useState<GoalFormState>(initialGoalForm);
  const [goalDraftInput, setGoalDraftInput] = useState("");
  const [goalDraft, setGoalDraft] = useState<GoalPlanDraft | null>(null);
  const [agentForm, setAgentForm] = useState<AgentFormState>(initialAgentForm);
  const [agentDraftInput, setAgentDraftInput] = useState("");
  const [agentDraft, setAgentDraft] = useState<AgentRoleDraft | null>(null);
  const [founderForm, setFounderForm] = useState<FounderFormState>(initialFounderForm);
  const [onboardingAdapters, setOnboardingAdapters] = useState<AdapterDiscovery[]>([]);
  const [onboardingMessages, setOnboardingMessages] = useState<OnboardingChatMessage[]>(
    buildInitialOnboardingMessages(0, true),
  );
  const [selectedOnboardingAdapterKind, setSelectedOnboardingAdapterKind] =
    useState<AdapterKind | null>(() => readDashboardUrlState().adapterKind);
  const [onboardingInput, setOnboardingInput] = useState("");
  const [onboardingDraft, setOnboardingDraft] = useState<CompanyOnboardingDraft | null>(null);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>(
    () => readDashboardUrlState().setup,
  );
  const [boardFilter, setBoardFilter] = useState("");
  const [activeView, setActiveView] = useState<AppView>(() => readDashboardUrlState().view);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isDashboardLoading, setIsDashboardLoading] = useState(false);
  const [isOnboardingAdaptersLoading, setIsOnboardingAdaptersLoading] = useState(true);
  const [isLiveSyncConnected, setIsLiveSyncConnected] = useState(false);
  const [isPending, startTransition] = useTransition();
  const previousSelectedCompanyIdRef = useRef<string | null>(null);

  function syncBrowserPath(
    overrides: Partial<{
      adapterKind: AdapterKind | null;
      agentId: string | null;
      hasCompanies: boolean;
      issueId: string | null;
      setup: OnboardingStep;
      squadId: string | null;
      view: AppView;
    }>,
    mode: "push" | "replace",
  ) {
    if (typeof window === "undefined") {
      return;
    }

    const nextUrl = buildDashboardUrl({
      adapterKind:
        overrides.adapterKind !== undefined
          ? overrides.adapterKind
          : selectedOnboardingAdapterKind,
      agentId: overrides.agentId !== undefined ? overrides.agentId : selectedAgentId,
      hasCompanies:
        overrides.hasCompanies !== undefined
          ? overrides.hasCompanies
          : companies.length > 0,
      issueId: overrides.issueId !== undefined ? overrides.issueId : selectedIssueId,
      setup: overrides.setup ?? onboardingStep,
      squadId:
        overrides.squadId !== undefined ? overrides.squadId : selectedCompanyId,
      view: overrides.view ?? activeView,
    });
    const nextResolvedUrl = `${nextUrl}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextResolvedUrl === currentUrl) {
      return;
    }

    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", nextResolvedUrl);
  }

  async function refreshCompanies(preferredCompanyId?: string | null) {
    const nextCompanies = await api.getCompanies();
    const urlState = readDashboardUrlState();
    const nextSelectedCompanyId = resolveSelectedCompanyId(
      nextCompanies,
      preferredCompanyId ?? urlState.squadId ?? selectedCompanyId,
    );

    startTransition(() => {
      setCompanies(nextCompanies);
      setSelectedCompanyId(nextSelectedCompanyId);
    });

    return { nextCompanies, nextSelectedCompanyId };
  }

  async function refreshOnboardingAdapters() {
    setIsOnboardingAdaptersLoading(true);

    try {
      const nextAdapters = await api.getAdapters();
      startTransition(() => {
        setOnboardingAdapters(nextAdapters);
      });
      return nextAdapters;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to inspect local adapters.",
      );
      return null;
    } finally {
      setIsOnboardingAdaptersLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadCompanies() {
      setIsOnboardingAdaptersLoading(true);
      const companiesPromise = api.getCompanies();
      const adaptersPromise = api.getAdapters();
      let companyLoadSucceeded = false;
      let companyCount = 0;

      try {
        const nextCompanies = await companiesPromise;
        if (cancelled) {
          return;
        }

        companyLoadSucceeded = true;
        companyCount = nextCompanies.length;

        const urlState = readDashboardUrlState();
        const nextSelectedCompanyId = resolveSelectedCompanyId(
          nextCompanies,
          urlState.squadId,
        );
        startTransition(() => {
          setCompanies(nextCompanies);
          setSelectedCompanyId(nextSelectedCompanyId);
        });
      } catch (loadError) {
        if (cancelled) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load companies.",
        );
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }

      try {
        const nextAdapters = await adaptersPromise;

        if (cancelled) {
          return;
        }

        startTransition(() => {
          setOnboardingAdapters(nextAdapters);
        });
      } catch (loadError) {
        if (cancelled) {
          return;
        }

        if (!companyLoadSucceeded || companyCount === 0) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to inspect local adapters.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsOnboardingAdaptersLoading(false);
        }
      }
    }

    void loadCompanies();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (companies.length > 0) {
      return;
    }

    const readyAdapters = onboardingAdapters.filter((adapter) => adapter.status === "ready");

    setOnboardingMessages((current) => {
      const hasConversationState =
        current.some((message) => message.role === "user") ||
        selectedOnboardingAdapterKind !== null ||
        onboardingDraft !== null;

      if (hasConversationState) {
        return current;
      }

      return buildInitialOnboardingMessages(
        readyAdapters.length,
        isOnboardingAdaptersLoading,
      );
    });
  }, [
    companies.length,
    isOnboardingAdaptersLoading,
    onboardingAdapters,
    onboardingDraft,
    selectedOnboardingAdapterKind,
  ]);

  useEffect(() => {
    if (companies.length > 0) {
      return;
    }

    if (onboardingStep !== "discovering-adapters" || isOnboardingAdaptersLoading) {
      return;
    }

    setOnboardingStep(resolveAdapterWizardStep(onboardingAdapters));
  }, [
    companies.length,
    isOnboardingAdaptersLoading,
    onboardingAdapters,
    onboardingStep,
  ]);

  useEffect(() => {
    if (!selectedOnboardingAdapterKind) {
      return;
    }

    const readyKinds = new Set(
      onboardingAdapters
        .filter((adapter) => adapter.status === "ready")
        .map((adapter) => adapter.kind),
    );

    if (!readyKinds.has(selectedOnboardingAdapterKind)) {
      setSelectedOnboardingAdapterKind(null);
      setOnboardingDraft(null);
      setFounderForm(initialFounderForm);
      setOnboardingStep(resolveAdapterWizardStep(onboardingAdapters));
    }
  }, [onboardingAdapters, selectedOnboardingAdapterKind]);

  useEffect(() => {
    const adapter =
      selectedOnboardingAdapterKind
        ? onboardingAdapters.find((item) => item.kind === selectedOnboardingAdapterKind) ?? null
        : null;

    if (!onboardingDraft || !adapter) {
      return;
    }

    const resolvedModel = resolveFounderDraftModel(
      onboardingDraft.founder.model,
      adapter.models,
      adapter.defaultModel,
    );

    if (!resolvedModel || founderForm.model === resolvedModel) {
      return;
    }

    const currentModel = founderForm.model.trim();
    const currentModelIsSupported =
      adapter.models.length === 0 || adapter.models.includes(currentModel);

    if (currentModelIsSupported && currentModel.length > 0) {
      return;
    }

    setFounderForm((current) => ({
      ...current,
      model: resolvedModel,
    }));
  }, [founderForm.model, onboardingAdapters, onboardingDraft, selectedOnboardingAdapterKind]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    function syncStateFromUrl() {
      const urlState = readDashboardUrlState();

      startTransition(() => {
        setActiveView(urlState.view);
        setSelectedAgentId(urlState.agentId);
        setSelectedIssueId(urlState.issueId);
        setOnboardingStep(urlState.setup);
        setSelectedOnboardingAdapterKind(urlState.adapterKind);

        if (companies.length > 0) {
          setSelectedCompanyId(resolveSelectedCompanyId(companies, urlState.squadId));
        }
      });
    }

    window.addEventListener("popstate", syncStateFromUrl);
    return () => {
      window.removeEventListener("popstate", syncStateFromUrl);
    };
  }, [companies, startTransition]);

  useEffect(() => {
    if (typeof window === "undefined" || isBootstrapping) {
      return;
    }

    if (companies.length > 0 && !selectedCompanyId) {
      return;
    }

    const nextUrl = buildDashboardUrl({
      adapterKind: selectedOnboardingAdapterKind,
      agentId: selectedAgentId,
      hasCompanies: companies.length > 0,
      issueId: selectedIssueId,
      setup: onboardingStep,
      squadId: selectedCompanyId,
      view: activeView,
    });
    const nextResolvedUrl = `${nextUrl}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (nextResolvedUrl !== currentUrl) {
      window.history.replaceState(null, "", nextResolvedUrl);
    }
  }, [
    activeView,
    companies.length,
    isBootstrapping,
    onboardingStep,
    selectedAgentId,
    selectedCompanyId,
    selectedIssueId,
    selectedOnboardingAdapterKind,
  ]);

  useEffect(() => {
    if (!dashboard || dashboard.agents.length === 0) {
      setSelectedAgentId(null);
      return;
    }

    if (!selectedAgentId || !dashboard.agents.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(dashboard.agents[0]?.id ?? null);
    }
  }, [dashboard, selectedAgentId]);

  useEffect(() => {
    if (!dashboard || !selectedIssueId) {
      return;
    }

    if (!dashboard.issues.some((issue) => issue.id === selectedIssueId)) {
      setSelectedIssueId(null);
    }
  }, [dashboard, selectedIssueId]);

  useEffect(() => {
    setGoalDraft(null);
    setGoalDraftInput("");
    setGoalForm(initialGoalForm);
    setAgentDraft(null);
    setAgentDraftInput("");
    setAgentForm(initialAgentForm);

    const previousSelectedCompanyId = previousSelectedCompanyIdRef.current;
    if (
      previousSelectedCompanyId !== null &&
      previousSelectedCompanyId !== selectedCompanyId
    ) {
      setSelectedIssueId(null);
    }

    previousSelectedCompanyIdRef.current = selectedCompanyId;
  }, [selectedCompanyId]);

  useEffect(() => {
    if (!selectedCompanyId || companies.length === 0) {
      setIsLiveSyncConnected(false);
      return;
    }

    setIsLiveSyncConnected(false);

    const stream = api.openDashboardStream(selectedCompanyId, {
      onDashboardUpdated: (event) => {
        if (event.companyId !== selectedCompanyId) {
          return;
        }

        startTransition(() => {
          setDashboard(event.dashboard);
          setCompanies((current) =>
            current.map((company) =>
              company.id === event.companyId
                ? {
                    ...company,
                    name: event.dashboard.company.name,
                    governanceMode: event.dashboard.company.governanceMode,
                    monthlyBudgetUsd: event.dashboard.company.monthlyBudgetUsd,
                  }
                : company,
            ),
          );
        });
        setIsLiveSyncConnected(true);
      },
      onError: () => {
        setIsLiveSyncConnected(false);
      },
    });

    return () => {
      setIsLiveSyncConnected(false);
      stream?.close();
    };
  }, [companies.length, selectedCompanyId, startTransition]);

  useEffect(() => {
    if (!dashboard) {
      return;
    }

    const currentAdapter =
      dashboard.adapters.find((adapter) => adapter.kind === agentForm.adapterKind) ?? null;

    if (currentAdapter?.status === "ready") {
      return;
    }

    const fallbackAdapter =
      dashboard.adapters.find((adapter) => adapter.status === "ready") ?? null;

    if (!fallbackAdapter) {
      return;
    }

    const fallbackModel = resolveFounderDraftModel(
      agentForm.model,
      fallbackAdapter.models,
      fallbackAdapter.defaultModel,
    );

    setAgentForm((current) => ({
      ...current,
      adapterKind: fallbackAdapter.kind,
      model: fallbackModel,
    }));
  }, [agentForm.adapterKind, agentForm.model, dashboard]);

  useEffect(() => {
    let cancelled = false;

    if (!selectedCompanyId) {
      setDashboard(null);
      setIsDashboardLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const companyId = selectedCompanyId;

    setDashboard(null);
    setIsDashboardLoading(true);

    async function loadDashboard() {
      try {
        const nextDashboard = await api.getDashboard(companyId);
        if (cancelled) {
          return;
        }

        if (typeof window !== "undefined") {
          window.localStorage.setItem(selectedCompanyStorageKey, companyId);
        }

        startTransition(() => {
          setDashboard(nextDashboard);
        });
      } catch (loadError) {
        if (cancelled) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load the selected company.",
        );
      } finally {
        if (!cancelled) {
          setIsDashboardLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [selectedCompanyId]);

  async function applyDashboard(
    action: Exclude<BusyAction, null>,
    request: Promise<DashboardData>,
    onSuccess?: () => void,
  ) {
    setBusyAction(action);
    setError(null);

    try {
      const nextDashboard = await request;
      startTransition(() => {
        setDashboard(nextDashboard);
      });
      onSuccess?.();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Something went wrong while updating Squadron.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleOnboardingWelcomeNext() {
    setError(null);
    const nextStep =
      isOnboardingAdaptersLoading
        ? "discovering-adapters"
        : resolveAdapterWizardStep(onboardingAdapters);
    setOnboardingStep(nextStep);
    syncBrowserPath({ hasCompanies: false, setup: nextStep }, "push");
  }

  async function handleOnboardingRetryAdapters() {
    setError(null);
    setOnboardingStep("discovering-adapters");
    syncBrowserPath({ hasCompanies: false, setup: "discovering-adapters" }, "push");
    const nextAdapters = await refreshOnboardingAdapters();

    if (nextAdapters) {
      const nextStep = resolveAdapterWizardStep(nextAdapters);
      setOnboardingStep(nextStep);
      syncBrowserPath({ hasCompanies: false, setup: nextStep }, "replace");
    }
  }

  function handleOnboardingBack() {
    setError(null);

    if (onboardingStep === "build-company") {
      setOnboardingStep("select-adapter");
      syncBrowserPath({ hasCompanies: false, setup: "select-adapter" }, "push");
      return;
    }

    if (
      onboardingStep === "select-adapter" ||
      onboardingStep === "adapter-error" ||
      onboardingStep === "discovering-adapters"
    ) {
      setOnboardingStep("welcome");
      syncBrowserPath({ hasCompanies: false, setup: "welcome", adapterKind: null }, "push");
    }
  }

  function handleOnboardingAdapterSelect(kind: AdapterKind) {
    setError(null);
    const selectedAdapter =
      onboardingAdapters.find((adapter) => adapter.kind === kind) ?? null;

    setSelectedOnboardingAdapterKind(kind);
    setOnboardingDraft(null);
    setOnboardingInput("");
    setCompanyForm(initialCompanyForm);
    setFounderForm({
      ...initialFounderForm,
      model: resolveFounderDraftModel(
        "",
        selectedAdapter?.models ?? [],
        selectedAdapter?.defaultModel ?? "",
      ),
    });
    setOnboardingMessages([]);
    syncBrowserPath(
      {
        adapterKind: kind,
        hasCompanies: false,
        setup: "select-adapter",
      },
      "push",
    );
  }

  function handleOnboardingAdapterContinue() {
    if (!selectedOnboardingAdapterKind) {
      return;
    }

    setError(null);
    setOnboardingStep("build-company");
    syncBrowserPath(
      {
        adapterKind: selectedOnboardingAdapterKind,
        hasCompanies: false,
        setup: "build-company",
      },
      "push",
    );
  }

  async function handleOnboardingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedOnboardingAdapterKind || !onboardingInput.trim()) {
      return;
    }

    const submittedInput = onboardingInput.trim();
    const userMessage = createChatMessage("user", submittedInput);
    const nextTranscript = [...onboardingMessages, userMessage];

    setBusyAction("onboarding-draft");
    setError(null);

    try {
      const draft = await api.generateCompanyDraft({
        adapterKind: selectedOnboardingAdapterKind,
        transcript: nextTranscript,
      });
      const selectedAdapter =
        onboardingAdapters.find((adapter) => adapter.kind === selectedOnboardingAdapterKind) ??
        null;
      const assistantMessage = createChatMessage(
        "assistant",
        buildDraftReadyMessage(draft),
      );

      startTransition(() => {
        setOnboardingDraft(draft);
        setCompanyForm(companyFormFromDraft(draft.company));
        setFounderForm(
          founderFormFromDraft(
            draft.founder,
            selectedAdapter?.models ?? [],
            selectedAdapter?.defaultModel ?? "",
          ),
        );
        setOnboardingMessages([...nextTranscript, assistantMessage]);
        setOnboardingInput(submittedInput);
        setOnboardingStep("build-company");
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to draft the squad onboarding flow.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleOnboardingApprove() {
    if (!selectedOnboardingAdapterKind) {
      return;
    }

    const selectedAdapter =
      onboardingAdapters.find((adapter) => adapter.kind === selectedOnboardingAdapterKind) ?? null;
    const onboardingValidation = validateOnboardingForms(
      companyForm,
      founderForm,
      selectedAdapter?.models ?? [],
    );

    if (!onboardingValidation.isValid) {
      setError("Review the draft fields before creating the squad.");
      return;
    }

    setBusyAction("onboarding-commit");
    setError(null);

    try {
      const commitResult = await api.commitCompanyOnboarding({
        adapterKind: selectedOnboardingAdapterKind,
        company: {
          name: companyForm.name,
          tagline: companyForm.tagline,
          mission: companyForm.mission,
          governanceMode: companyForm.governanceMode,
          monthlyBudgetUsd: Number(companyForm.monthlyBudgetUsd),
        },
        founder: {
          name: founderForm.name,
          title: founderForm.title,
          department: founderForm.department,
          roleSummary: founderForm.roleSummary,
          budgetMonthlyUsd: Number(founderForm.budgetMonthlyUsd),
          autonomy: founderForm.autonomy,
          model: founderForm.model,
        },
      });

      await refreshCompanies(commitResult.company.id);

      startTransition(() => {
        setOnboardingDraft(null);
        setSelectedOnboardingAdapterKind(null);
        setOnboardingInput("");
        setOnboardingStep("welcome");
        setOnboardingMessages(
          buildInitialOnboardingMessages(
            onboardingAdapters.filter((adapter) => adapter.status === "ready").length,
            false,
          ),
        );
        setCompanyForm(initialCompanyForm);
        setFounderForm(initialFounderForm);
        setActiveView("command");
      });
      syncBrowserPath(
        {
          hasCompanies: true,
          setup: "welcome",
          squadId: commitResult.company.id,
          view: "command",
        },
        "replace",
      );
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to create the squad from the onboarding draft.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleRunGoal() {
    if (!goal || !selectedCompanyId) {
      return;
    }

    void applyDashboard("run", api.runGoal(selectedCompanyId, goal.id));
  }

  function handleReassignGoal() {
    if (!goal || !selectedCompanyId) {
      return;
    }

    void applyDashboard("goal-reassign", api.reassignGoal(selectedCompanyId, goal.id));
  }

  function handleSelectAgent(agentId: string) {
    setSelectedAgentId(agentId);
    setSelectedIssueId(null);
    syncBrowserPath(
      {
        agentId,
        issueId: null,
        view: "agents",
      },
      "push",
    );
  }

  function handleSelectIssue(issueId: string | null, viewOverride?: AppView) {
    if (viewOverride) {
      setActiveView(viewOverride);
    }

    setSelectedIssueId(issueId);
    syncBrowserPath(
      {
        issueId,
        view: viewOverride ?? activeView,
      },
      "push",
    );
  }

  function handleCloseInboxItem(inboxId: string) {
    if (!selectedCompanyId) {
      return;
    }

    void applyDashboard("inbox", api.closeInboxItem(selectedCompanyId, inboxId));
  }

  function handleRespondToInboxReview(
    inboxId: string,
    input: {
      action: "approve" | "request_changes";
      feedback: string;
    },
  ) {
    if (!selectedCompanyId) {
      return;
    }

    void applyDashboard("inbox", api.respondToInboxReview(selectedCompanyId, inboxId, input));
  }

  async function handleIssueMove(
    issueId: string,
    lane: KanbanLane,
    position: number,
  ) {
    if (!selectedCompanyId || !dashboard) {
      return;
    }

    const previousDashboard = dashboard;
    const optimisticIssues = moveBoardIssue(dashboard.issues, issueId, lane, position);

    startTransition(() => {
      setDashboard({
        ...dashboard,
        issues: optimisticIssues,
      });
    });

    setBusyAction("board");
    setError(null);

    try {
      const nextDashboard = await api.updateIssuePlacement(selectedCompanyId, issueId, {
        lane,
        position,
      });

      startTransition(() => {
        setDashboard(nextDashboard);
      });
    } catch (requestError) {
      startTransition(() => {
        setDashboard(previousDashboard);
      });
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update the board.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGoalDraftSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCompanyId || !dashboard) {
      return;
    }

    const prompt = goalDraftInput.trim();
    if (!prompt) {
      return;
    }

    const selectedDraftAdapter = selectGoalDraftAdapter(dashboard.adapters, dashboard.agents);

    if (!selectedDraftAdapter) {
      setError("No ready adapter is available to plan an objective.");
      return;
    }

    setBusyAction("goal-draft");
    setError(null);
    setGoalDraft(null);

    try {
      const draft = await api.generateGoalDraft(selectedCompanyId, {
        adapterKind: selectedDraftAdapter.kind,
        prompt,
      });

      startTransition(() => {
        setGoalDraft(draft);
        setGoalForm(goalFormFromDraft(draft.goal));
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to break the objective into a draft plan.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  function handleGoalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCompanyId) {
      return;
    }

    const validation = validateGoalForm(goalForm);
    if (!validation.isValid) {
      setError("Review the objective fields before creating the plan.");
      return;
    }

    const payload: CreateGoalInput = {
      title: goalForm.title,
      description: goalForm.description,
      targetMetric: goalForm.targetMetric,
      budgetCapUsd: Number(goalForm.budgetCapUsd),
    };

    void applyDashboard("goal", api.createGoal(selectedCompanyId, payload), () => {
      setGoalDraft(null);
      setGoalDraftInput("");
      setGoalForm(initialGoalForm);
      setActiveView("goals");
    });
  }

  function handleAgentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCompanyId) {
      return;
    }

    const payload: CreateAgentInput = {
      name: agentForm.name,
      title: agentForm.title,
      department: agentForm.department,
      roleSummary: agentForm.roleSummary,
      reportsToId: agentForm.reportsToId || null,
      adapterKind: agentForm.adapterKind,
      budgetMonthlyUsd: Number(agentForm.budgetMonthlyUsd),
      autonomy: agentForm.autonomy,
      model: agentForm.model,
    };

    void applyDashboard("agent", api.createAgent(selectedCompanyId, payload), () => {
      const availableAdapters = dashboard?.adapters ?? onboardingAdapters;
      const fallbackAdapter =
        availableAdapters.find((adapter) => adapter.kind === agentForm.adapterKind) ??
        availableAdapters.find((adapter) => adapter.status === "ready") ??
        null;

      setAgentForm({
        ...initialAgentForm,
        adapterKind: fallbackAdapter?.kind ?? initialAgentForm.adapterKind,
        model: fallbackAdapter?.defaultModel ?? "",
      });
      setAgentDraft(null);
      setAgentDraftInput("");
      setActiveView("squad");
    });
  }

  function handleCompanyUpdate(payload: CompanyFormState) {
    if (!selectedCompanyId) {
      return;
    }

    const request = api.updateCompany(selectedCompanyId, {
      name: payload.name,
      tagline: payload.tagline,
      mission: payload.mission,
      governanceMode: payload.governanceMode,
      monthlyBudgetUsd: Number(payload.monthlyBudgetUsd),
    });

    void applyDashboard("company", request, () => {
      void refreshCompanies(selectedCompanyId);
    });
  }

  async function handleAgentDraftSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCompanyId || !dashboard) {
      return;
    }

    const prompt = agentDraftInput.trim();
    if (!prompt) {
      return;
    }

    const selectedDraftAdapter =
      dashboard.adapters.find(
        (adapter) =>
          adapter.kind === agentForm.adapterKind && adapter.status === "ready",
      ) ??
      dashboard.adapters.find((adapter) => adapter.status === "ready") ??
      null;

    if (!selectedDraftAdapter) {
      setError("No ready adapter is available to draft a new role.");
      return;
    }

    setBusyAction("agent-draft");
    setError(null);
    setAgentDraft(null);

    try {
      const draft = await api.generateAgentDraft(selectedCompanyId, {
        adapterKind: selectedDraftAdapter.kind,
        prompt,
      });

      startTransition(() => {
        setAgentDraft(draft);
        setAgentForm(agentFormFromDraft(draft.role, dashboard.adapters));
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to draft a new role for this squad.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  const isLoadingView =
    isBootstrapping || (selectedCompanyId !== null && (isDashboardLoading || !dashboard));
  const selectedOnboardingAdapter =
    onboardingAdapters.find((adapter) => adapter.kind === selectedOnboardingAdapterKind) ?? null;
  const onboardingValidation = validateOnboardingForms(
    companyForm,
    founderForm,
    selectedOnboardingAdapter?.models ?? [],
  );
  const goalValidation = validateGoalForm(goalForm);

  if (isLoadingView) {
    return (
      <main className="min-h-screen bg-background px-6 py-12 text-foreground">
        <AppBackground />
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary-foreground/90">
            <Bot className="h-4 w-4" />
            Loading squad context
          </div>
          <Card className={cn(panelClassName, "bg-card/70")}>
            <CardContent className="p-10">
              <div className="space-y-3">
                <div className="h-4 w-48 animate-pulse rounded-full bg-muted" />
                <div className="h-10 w-3/4 animate-pulse rounded-full bg-muted/70" />
                <div className="h-48 animate-pulse rounded-3xl bg-muted/50" />
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  if (companies.length === 0) {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <AppBackground />
        <div className="relative">
          <CompanyCreationView
            adapters={onboardingAdapters}
            busyAction={busyAction}
            companyForm={companyForm}
            error={error}
            founderForm={founderForm}
            isAdapterLoading={isOnboardingAdaptersLoading}
            onboardingDraft={onboardingDraft}
            onboardingInput={onboardingInput}
            onboardingMessages={onboardingMessages}
            onboardingStep={onboardingStep}
            onCompanyApprove={handleOnboardingApprove}
            onOnboardingAdapterContinue={handleOnboardingAdapterContinue}
            onOnboardingAdapterSelect={handleOnboardingAdapterSelect}
            onOnboardingBack={handleOnboardingBack}
            onOnboardingInputChange={setOnboardingInput}
            onOnboardingRetryAdapters={handleOnboardingRetryAdapters}
            onOnboardingSubmit={handleOnboardingSubmit}
            onOnboardingWelcomeNext={handleOnboardingWelcomeNext}
            selectedAdapterKind={selectedOnboardingAdapterKind}
            selectedAdapterModels={selectedOnboardingAdapter?.models ?? []}
            setCompanyForm={setCompanyForm}
            setFounderForm={setFounderForm}
            validation={onboardingValidation}
          />
        </div>
      </main>
    );
  }

  if (!dashboard || !selectedCompanyId) {
    return (
      <main className="min-h-screen bg-background px-6 py-12 text-foreground">
        <AppBackground />
        <div className="mx-auto max-w-4xl">
          <Card className={panelClassName}>
            <CardContent className="p-10">
              <div className="space-y-3">
                <div className="text-2xl font-display text-white">
                  Unable to load the selected company
                </div>
                <p className="text-sm leading-7 text-muted-foreground">
                  {error ?? "Select a different company context and try again."}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const goal = dashboard.goal;
  const agentMap = new Map(dashboard.agents.map((agent) => [agent.id, agent]));
  const sortedIssues = sortIssuesByUrgency(dashboard.issues);
  const sortedInbox = [...dashboard.inbox].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
  const actionableInbox = sortedInbox.filter(
    (item) => item.toEntity === "user" && item.status !== "closed",
  );
  const sortedTraffic = [...dashboard.traffic].sort((left, right) => {
    const utilizationDelta = right.utilization - left.utilization;
    if (utilizationDelta !== 0) {
      return utilizationDelta;
    }

    return right.costTodayUsd - left.costTodayUsd;
  });

  const activeIssueCount = dashboard.issues.filter((issue) => issue.lane !== "done").length;
  const blockedIssueCount = dashboard.issues.filter((issue) => issue.lane === "blocked").length;
  const doneIssueCount = dashboard.issues.filter((issue) => issue.lane === "done").length;
  const milestoneIssueCount = dashboard.issues.filter((issue) => issue.milestone).length;
  const unreadInboxCount = actionableInbox.filter((item) => item.status === "unread").length;
  const openInboxCount = actionableInbox.length;
  const riskInboxCount = actionableInbox.filter((item) => item.kind === "risk").length;
  const reviewInboxCount = actionableInbox.filter((item) => item.kind === "decision").length;
  const canDraftGoals = Boolean(selectGoalDraftAdapter(dashboard.adapters, dashboard.agents));
  const focusIssues = sortedIssues.filter((issue) => issue.lane !== "done").slice(0, 4);
  const runLabel =
    busyAction === "run"
      ? "Advancing cycle..."
      : goal?.status === "draft"
        ? "Approve + Run"
        : "Advance Cycle";
  const runDisabled =
    !goal ||
    busyAction === "run" ||
    busyAction === "goal-reassign" ||
    goal.status === "completed";
  const reassignDisabled =
    !goal || busyAction === "run" || busyAction === "goal-reassign";

  const navItems: NavItem[] = [
    {
      id: "command",
      group: "Overview",
      label: "Overview",
      description: "Company snapshot",
      icon: <Workflow className="h-4 w-4" />,
      count: goal?.status ?? "setup",
    },
    {
      id: "goals",
      group: "Work",
      label: "Goals",
      description: "Strategic direction",
      icon: <Target className="h-4 w-4" />,
      count: goal ? "1" : "0",
    },
    {
      id: "board",
      group: "Work",
      label: "Board",
      description: "Execution lanes",
      icon: <Layers3 className="h-4 w-4" />,
      count: `${activeIssueCount}`,
    },
    {
      id: "inbox",
      group: "Work",
      label: "Inbox",
      description: "Decisions and risks",
      icon: <Mail className="h-4 w-4" />,
      count: `${openInboxCount}`,
    },
    {
      id: "agents",
      group: "Squad",
      label: "Agents",
      description: "Roles and activity",
      icon: <GitBranch className="h-4 w-4" />,
      count: `${dashboard.agents.length}`,
    },
    {
      id: "squad",
      group: "Squad",
      label: "Squad",
      description: "Settings and adapters",
      icon: <Bot className="h-4 w-4" />,
    },
  ];

  return (
    <main className="min-h-screen bg-background text-foreground">
      <AppBackground />
      <div className="relative mx-auto max-w-[1640px] px-4 py-4 sm:px-6 lg:px-8">
        <div className="grid gap-4 lg:grid-cols-[290px,minmax(0,1fr)] xl:grid-cols-[310px,minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)]">
            <AppShellNav
              activeView={activeView}
              companies={companies}
              companyBudgetUsd={dashboard.company.monthlyBudgetUsd}
              companyName={dashboard.company.name}
              error={error}
              isLiveSyncConnected={isLiveSyncConnected}
              isPending={isPending}
              navItems={navItems}
              onCompanyChange={(companyId) => {
                setSelectedCompanyId(companyId);
                setSelectedIssueId(null);
                syncBrowserPath({ hasCompanies: true, issueId: null, squadId: companyId }, "push");
              }}
              onViewChange={(view) => {
                setActiveView(view);
                syncBrowserPath({ hasCompanies: true, view }, "push");
              }}
              selectedCompanyId={selectedCompanyId}
              tagline={dashboard.company.tagline}
            />
          </aside>

          <section className="min-w-0">
            <div className="space-y-4">
              {activeView === "command" ? (
                <CommandDeckView
                  activeIssueCount={activeIssueCount}
                  blockedIssueCount={blockedIssueCount}
                  dashboard={dashboard}
                  focusIssues={focusIssues}
                  goal={goal}
                  openInboxCount={openInboxCount}
                  recentInbox={actionableInbox.slice(0, 3)}
                />
              ) : null}

              {activeView === "goals" ? (
                <GoalsView
                  agents={dashboard.agents}
                  busyAction={busyAction}
                  canDraftObjectives={canDraftGoals}
                  error={error}
                  goal={goal}
                  goalDraft={goalDraft}
                  goalDraftInput={goalDraftInput}
                  goalForm={goalForm}
                  issuePreview={goalDraft?.issuePreview ?? sortedIssues.slice(0, 6)}
                  milestoneIssueCount={milestoneIssueCount}
                  onGoalDraftInputChange={setGoalDraftInput}
                  onGoalDraftSubmit={handleGoalDraftSubmit}
                  onReassignGoal={handleReassignGoal}
                  onGoalSubmit={handleGoalSubmit}
                  onRunGoal={handleRunGoal}
                  reassignDisabled={reassignDisabled}
                  runDisabled={runDisabled}
                  runLabel={runLabel}
                  setGoalForm={setGoalForm}
                  taskCount={dashboard.issues.length}
                  validation={goalValidation}
                />
              ) : null}

              {activeView === "board" ? (
                <BoardView
                  agentMap={agentMap}
                  blockedIssueCount={blockedIssueCount}
                  boardFilter={boardFilter}
                  busyAction={busyAction}
                  companyId={dashboard.company.id}
                  doneIssueCount={doneIssueCount}
                  issues={dashboard.issues}
                  milestoneIssueCount={milestoneIssueCount}
                  onBoardFilterChange={setBoardFilter}
                  onIssueMove={handleIssueMove}
                  onIssueSelect={(issueId) => handleSelectIssue(issueId, "board")}
                  onRunGoal={handleRunGoal}
                  onCloseIssue={() => handleSelectIssue(null, "board")}
                  runDisabled={runDisabled}
                  runLabel={runLabel}
                  selectedIssueId={selectedIssueId}
                  totalIssues={dashboard.issues.length}
                />
              ) : null}

              {activeView === "inbox" ? (
                <InboxView
                  agentMap={agentMap}
                  busyAction={busyAction}
                  companyId={dashboard.company.id}
                  issues={sortedIssues}
                  onCloseItem={handleCloseInboxItem}
                  onOpenIssue={(issueId) => handleSelectIssue(issueId, "board")}
                  onRespondToReview={handleRespondToInboxReview}
                  openInboxCount={openInboxCount}
                  riskInboxCount={riskInboxCount}
                  reviewInboxCount={reviewInboxCount}
                  sortedInbox={actionableInbox}
                  unreadInboxCount={unreadInboxCount}
                />
              ) : null}

              {activeView === "agents" ? (
                <AgentsView
                  agents={dashboard.agents}
                  companyId={dashboard.company.id}
                  inbox={sortedInbox}
                  issues={sortedIssues}
                  onSelectIssue={(issueId) => handleSelectIssue(issueId, "agents")}
                  selectedAgentId={selectedAgentId}
                  selectedIssueId={selectedIssueId}
                  traffic={sortedTraffic}
                  onSelectAgent={handleSelectAgent}
                />
              ) : null}

              {activeView === "squad" ? (
                <SquadView
                  adapters={dashboard.adapters}
                  agentDraft={agentDraft}
                  agentDraftInput={agentDraftInput}
                  agentForm={agentForm}
                  agents={dashboard.agents}
                  busyAction={busyAction}
                  company={dashboard.company}
                  metrics={dashboard.metrics}
                  onCompanyUpdate={handleCompanyUpdate}
                  onAgentDraftInputChange={setAgentDraftInput}
                  onAgentDraftSubmit={handleAgentDraftSubmit}
                  onAgentSubmit={handleAgentSubmit}
                  setAgentForm={setAgentForm}
                />
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

export default App;
