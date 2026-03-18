import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import {
  createAgentDraftInputSchema,
  commitCompanyOnboardingInputSchema,
  createCompanyInputSchema,
  createAgentInputSchema,
  createCompanyDraftInputSchema,
  createGoalDraftInputSchema,
  createGoalInputSchema,
  respondToInboxReviewInputSchema,
  updateIssuePlacementInputSchema,
} from "@squadron/shared";
import { discoverAllAdapters } from "./adapters";
import {
  createDashboardHeartbeatEvent,
  createDashboardUpdatedEvent,
  publishDashboardEvent,
  subscribeToDashboardEvents,
} from "./events";
import {
  generateAgentDraft,
  generateCompanyDraft,
  generateGoalDraft,
  OnboardingError,
} from "./onboarding";
import {
  closeInboxItem,
  createCompany,
  createAgent,
  createCompanyWithFounder,
  createGoal,
  getIssueActivity,
  listCompanies,
  loadDashboardData,
  recordAdapterUsage,
  respondToInboxReview,
  reassignGoalWork,
  runGoalCycle,
  updateIssuePlacement,
  updateCompany,
} from "./store";

const app = new Hono();
const port = Number(process.env.PORT || 8787);

app.use(
  "/api/*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowHeaders: ["Content-Type"],
  }),
);

app.get("/api/health", (c) =>
  c.json({
    status: "ok",
    service: "squadron-api",
    timestamp: new Date().toISOString(),
  }),
);

app.get("/api/companies", (c) => {
  return c.json(listCompanies());
});

app.get("/api/adapters", async (c) => {
  const adapters = await discoverAllAdapters();
  return c.json(adapters);
});

app.post("/api/companies", async (c) => {
  const payload = await c.req.json();
  const result = createCompanyInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid company payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const company = createCompany(result.data);
  return c.json(company, 201);
});

app.patch("/api/companies/:companyId", async (c) => {
  const companyId = c.req.param("companyId");
  const payload = await c.req.json();
  const result = createCompanyInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid company payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const company = updateCompany(companyId, result.data);
  if (!company) {
    return c.json({ error: "Company not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "company-updated",
    }),
  );

  return c.json(dashboard);
});

app.post("/api/onboarding/company-draft", async (c) => {
  const payload = await c.req.json();
  const result = createCompanyDraftInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid onboarding draft payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  try {
    const generated = await generateCompanyDraft(result.data);
    recordAdapterUsage({
      companyId: null,
      adapterKind: result.data.adapterKind,
      operation: "company-draft",
      ...generated.usage,
    });
    return c.json(generated.draft, 201);
  } catch (error) {
    if (error instanceof OnboardingError) {
      return c.json(
        { error: error.message },
        { status: error.status as 400 | 404 | 409 | 422 | 502 | 503 },
      );
    }

    throw error;
  }
});

app.post("/api/onboarding/company-commit", async (c) => {
  const payload = await c.req.json();
  const result = commitCompanyOnboardingInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid onboarding commit payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const commitResult = createCompanyWithFounder(result.data);
  return c.json(commitResult, 201);
});

app.get("/api/companies/:companyId/dashboard", async (c) => {
  const companyId = c.req.param("companyId");
  const dashboard = await loadDashboardData(companyId);

  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  return c.json(dashboard);
});

app.get("/api/companies/:companyId/issues/:issueId/activity", (c) => {
  const companyId = c.req.param("companyId");
  const issueId = c.req.param("issueId");
  const activity = getIssueActivity(companyId, issueId);

  if (!activity) {
    return c.json({ error: "Issue not found" }, 404);
  }

  return c.json(activity);
});

app.get("/api/companies/:companyId/events", async (c) => {
  const companyId = c.req.param("companyId");
  const dashboard = await loadDashboardData(companyId);

  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  c.header("Cache-Control", "no-cache");
  c.header("X-Accel-Buffering", "no");

  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: "dashboard.updated",
      data: JSON.stringify(
        createDashboardUpdatedEvent({
          companyId,
          dashboard,
          reason: "initial",
        }),
      ),
      id: crypto.randomUUID(),
    });

    await new Promise<void>((resolve) => {
      const unsubscribe = subscribeToDashboardEvents(companyId, (event) => {
        void stream.writeSSE({
          event: event.type,
          data: JSON.stringify(event),
          id: crypto.randomUUID(),
        });
      });

      const heartbeatTimer = setInterval(() => {
        const heartbeat = createDashboardHeartbeatEvent(companyId);
        void stream.writeSSE({
          event: heartbeat.type,
          data: JSON.stringify(heartbeat),
          id: crypto.randomUUID(),
        });
      }, 15_000);

      stream.onAbort(() => {
        clearInterval(heartbeatTimer);
        unsubscribe();
        resolve();
      });
    });
  });
});

app.post("/api/companies/:companyId/agents", async (c) => {
  const companyId = c.req.param("companyId");
  const payload = await c.req.json();
  const result = createAgentInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid agent payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const agent = createAgent(companyId, result.data);
  if (!agent) {
    return c.json({ error: "Company not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "agent-created",
    }),
  );

  return c.json(dashboard, 201);
});

app.post("/api/companies/:companyId/agent-draft", async (c) => {
  const companyId = c.req.param("companyId");
  const payload = await c.req.json();
  const result = createAgentDraftInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid role draft payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  try {
    const generated = await generateAgentDraft(
      dashboard.company,
      dashboard.agents,
      result.data,
    );
    recordAdapterUsage({
      companyId,
      adapterKind: result.data.adapterKind,
      operation: "agent-draft",
      ...generated.usage,
    });
    return c.json(generated.draft, 201);
  } catch (error) {
    if (error instanceof OnboardingError) {
      return c.json(
        { error: error.message },
        { status: error.status as 400 | 404 | 409 | 422 | 502 | 503 },
      );
    }

    throw error;
  }
});

app.post("/api/companies/:companyId/goal-draft", async (c) => {
  const companyId = c.req.param("companyId");
  const payload = await c.req.json();
  const result = createGoalDraftInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid goal draft payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  try {
    const generated = await generateGoalDraft(
      dashboard.company,
      dashboard.agents,
      result.data,
    );
    recordAdapterUsage({
      companyId,
      adapterKind: result.data.adapterKind,
      operation: "goal-draft",
      ...generated.usage,
    });
    return c.json(generated.draft, 201);
  } catch (error) {
    if (error instanceof OnboardingError) {
      return c.json(
        { error: error.message },
        { status: error.status as 400 | 404 | 409 | 422 | 502 | 503 },
      );
    }

    throw error;
  }
});

app.post("/api/companies/:companyId/goals", async (c) => {
  const companyId = c.req.param("companyId");
  const payload = await c.req.json();
  const result = createGoalInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid goal payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const goal = createGoal(companyId, result.data);
  if (!goal) {
    return c.json({ error: "Company not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "goal-created",
    }),
  );

  return c.json(dashboard, 201);
});

app.post("/api/companies/:companyId/goals/:goalId/run", async (c) => {
  const companyId = c.req.param("companyId");
  const goalId = c.req.param("goalId");
  const goal = await runGoalCycle(companyId, goalId);

  if (!goal) {
    return c.json({ error: "Goal not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "goal-cycle",
    }),
  );

  return c.json(dashboard);
});

app.post("/api/companies/:companyId/goals/:goalId/reassign", async (c) => {
  const companyId = c.req.param("companyId");
  const goalId = c.req.param("goalId");
  const goal = reassignGoalWork(companyId, goalId);

  if (!goal) {
    return c.json({ error: "Goal not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "goal-reassigned",
    }),
  );

  return c.json(dashboard);
});

app.patch("/api/companies/:companyId/issues/:issueId", async (c) => {
  const companyId = c.req.param("companyId");
  const issueId = c.req.param("issueId");
  const payload = await c.req.json();
  const result = updateIssuePlacementInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid issue placement payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const updated = updateIssuePlacement(companyId, issueId, result.data);
  if (!updated) {
    return c.json({ error: "Issue not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "issue-moved",
    }),
  );

  return c.json(dashboard);
});

app.post("/api/companies/:companyId/inbox/:inboxId/close", async (c) => {
  const companyId = c.req.param("companyId");
  const inboxId = c.req.param("inboxId");
  const closed = closeInboxItem(companyId, inboxId);

  if (!closed) {
    return c.json({ error: "Inbox item not found" }, 404);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "inbox-updated",
    }),
  );

  return c.json(dashboard);
});

app.post("/api/companies/:companyId/inbox/:inboxId/respond", async (c) => {
  const companyId = c.req.param("companyId");
  const inboxId = c.req.param("inboxId");
  const payload = await c.req.json();
  const result = respondToInboxReviewInputSchema.safeParse(payload);

  if (!result.success) {
    return c.json(
      {
        error: "Invalid review response payload",
        issues: result.error.issues,
      },
      400,
    );
  }

  const response = respondToInboxReview(companyId, inboxId, result.data);

  if (response === "not_found") {
    return c.json({ error: "Inbox item not found" }, 404);
  }

  if (response === "invalid") {
    return c.json({ error: "Inbox item cannot be reviewed" }, 409);
  }

  if (response === "conflict") {
    return c.json({ error: "This review is no longer waiting on a decision" }, 409);
  }

  const dashboard = await loadDashboardData(companyId);
  if (!dashboard) {
    return c.json({ error: "Company not found" }, 404);
  }

  publishDashboardEvent(
    createDashboardUpdatedEvent({
      companyId,
      dashboard,
      reason: "inbox-updated",
    }),
  );

  return c.json(dashboard);
});

app.onError((error, c) => {
  console.error(error);
  return c.json(
    {
      error: "Unexpected server error",
      message: error.message,
    },
    500,
  );
});

console.log(`Squadron API listening on http://localhost:${port}`);

Bun.serve({
  idleTimeout: 255,
  port,
  fetch: app.fetch,
});
