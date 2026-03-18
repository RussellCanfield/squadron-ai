import type { AdapterKind } from "@squadron/shared";
import type { AppView, OnboardingStep } from "./types";

const adapterKinds = new Set<AdapterKind>(["claude-code", "codex", "copilot-cli", "langchain"]);

const dashboardViewSegments: Record<AppView, string> = {
  command: "overview",
  goals: "goals",
  board: "board",
  inbox: "inbox",
  agents: "agents",
  squad: "squad",
};

const dashboardViewsBySegment = new Map<string, AppView>([
  ["command", "command"],
  ["overview", "command"],
  ["goals", "goals"],
  ["board", "board"],
  ["inbox", "inbox"],
  ["agents", "agents"],
  ["squad", "squad"],
]);

export type DashboardUrlState = {
  adapterKind: AdapterKind | null;
  agentId: string | null;
  issueId: string | null;
  setup: OnboardingStep;
  squadId: string | null;
  view: AppView;
};

function getPathSegments(pathname?: string) {
  const nextPathname =
    typeof pathname === "string"
      ? pathname
      : typeof window !== "undefined"
        ? window.location.pathname
        : "/";

  return nextPathname
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));
}

function getLegacySearchParams(search?: string) {
  const nextSearch =
    typeof search === "string"
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";

  return new URLSearchParams(nextSearch);
}

export function readDashboardUrlState(pathname?: string): DashboardUrlState {
  const segments = getPathSegments(pathname);
  const searchParams = getLegacySearchParams();
  const agentId = searchParams.get("agent");
  const issueId = searchParams.get("issue");

  if (segments[0] === "setup") {
    const setupSegment = segments[1];
    const detailSegment = segments[2];
    const adapterKind = adapterKinds.has(detailSegment as AdapterKind)
      ? (detailSegment as AdapterKind)
      : null;

    if (setupSegment === "build") {
      return {
        adapterKind,
        agentId: null,
        issueId: null,
        setup: "build-company",
        squadId: null,
        view: "command",
      };
    }

    if (setupSegment === "adapters") {
      return {
        adapterKind,
        agentId: null,
        issueId: null,
        setup:
          detailSegment === "searching"
            ? "discovering-adapters"
            : detailSegment === "error"
              ? "adapter-error"
              : "select-adapter",
        squadId: null,
        view: "command",
      };
    }

    return {
      adapterKind: null,
      agentId: null,
      issueId: null,
      setup: "welcome",
      squadId: null,
      view: "command",
    };
  }

  if (segments[0] === "squads") {
    const squadId = segments[1] ? decodeURIComponent(segments[1]) : null;
    const view = dashboardViewsBySegment.get(segments[2] ?? "overview") ?? "command";

    return {
      adapterKind: null,
      agentId,
      issueId,
      setup: "welcome",
      squadId,
      view,
    };
  }

  const legacyParams = searchParams;
  const legacyView = legacyParams.get("view");
  const legacySetup = legacyParams.get("setup");
  const legacyAdapter = legacyParams.get("adapter");

  if (legacyParams.size > 0) {
    return {
      adapterKind: adapterKinds.has(legacyAdapter as AdapterKind)
        ? (legacyAdapter as AdapterKind)
        : null,
      agentId,
      issueId,
      setup:
        legacySetup === "discovering-adapters" ||
        legacySetup === "select-adapter" ||
        legacySetup === "adapter-error" ||
        legacySetup === "build-company" ||
        legacySetup === "welcome"
          ? legacySetup
          : "welcome",
      squadId: legacyParams.get("squad"),
      view: dashboardViewsBySegment.get(legacyView ?? "overview") ?? "command",
    };
  }

  return {
    adapterKind: null,
    agentId: null,
    issueId: null,
    setup: "welcome",
    squadId: null,
    view: "command",
  };
}

export function buildDashboardPath(input: {
  adapterKind: AdapterKind | null;
  hasCompanies: boolean;
  setup: OnboardingStep;
  squadId: string | null;
  view: AppView;
}) {
  if (input.hasCompanies && input.squadId) {
    return `/squads/${encodeURIComponent(input.squadId)}/${dashboardViewSegments[input.view]}`;
  }

  switch (input.setup) {
    case "discovering-adapters":
      return "/setup/adapters/searching";
    case "select-adapter":
      return input.adapterKind
        ? `/setup/adapters/${encodeURIComponent(input.adapterKind)}`
        : "/setup/adapters";
    case "adapter-error":
      return "/setup/adapters/error";
    case "build-company":
      return input.adapterKind
        ? `/setup/build/${encodeURIComponent(input.adapterKind)}`
        : "/setup/build";
    case "welcome":
    default:
      return "/setup/welcome";
  }
}

export function buildDashboardUrl(input: {
  adapterKind: AdapterKind | null;
  agentId: string | null;
  hasCompanies: boolean;
  issueId: string | null;
  setup: OnboardingStep;
  squadId: string | null;
  view: AppView;
}) {
  const path = buildDashboardPath(input);

  if (!input.hasCompanies || !input.squadId) {
    return path;
  }

  const searchParams = new URLSearchParams();

  if (input.view === "agents" && input.agentId) {
    searchParams.set("agent", input.agentId);
  }

  if ((input.view === "agents" || input.view === "board") && input.issueId) {
    searchParams.set("issue", input.issueId);
  }

  const search = searchParams.toString();
  return search ? `${path}?${search}` : path;
}
