import type {
  DashboardData,
  DashboardEventReason,
  DashboardHeartbeatEvent,
  DashboardUpdatedEvent,
} from "@squadron/shared";

type DashboardSubscriber = (event: DashboardUpdatedEvent) => void;

const subscribersByCompany = new Map<string, Set<DashboardSubscriber>>();

function currentTimestamp() {
  return new Date().toISOString();
}

export function createDashboardUpdatedEvent(input: {
  companyId: string;
  dashboard: DashboardData;
  reason: DashboardEventReason;
}): DashboardUpdatedEvent {
  return {
    type: "dashboard.updated",
    companyId: input.companyId,
    dashboard: input.dashboard,
    reason: input.reason,
    timestamp: currentTimestamp(),
  };
}

export function createDashboardHeartbeatEvent(companyId: string): DashboardHeartbeatEvent {
  return {
    type: "heartbeat",
    companyId,
    timestamp: currentTimestamp(),
  };
}

export function subscribeToDashboardEvents(
  companyId: string,
  subscriber: DashboardSubscriber,
) {
  const subscribers = subscribersByCompany.get(companyId) ?? new Set<DashboardSubscriber>();
  subscribers.add(subscriber);
  subscribersByCompany.set(companyId, subscribers);

  return () => {
    const currentSubscribers = subscribersByCompany.get(companyId);
    if (!currentSubscribers) {
      return;
    }

    currentSubscribers.delete(subscriber);
    if (currentSubscribers.size === 0) {
      subscribersByCompany.delete(companyId);
    }
  };
}

export function publishDashboardEvent(event: DashboardUpdatedEvent) {
  const subscribers = subscribersByCompany.get(event.companyId);

  if (!subscribers || subscribers.size === 0) {
    return;
  }

  for (const subscriber of [...subscribers]) {
    subscriber(event);
  }
}
