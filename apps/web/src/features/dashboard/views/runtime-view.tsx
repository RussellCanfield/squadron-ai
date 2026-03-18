import type { AdapterDiscovery, DashboardData, OrgAgent } from "@squadron/shared";
import { Banknote, Bot, Gauge, Layers3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { AdapterCard } from "../adapter-card";
import { insetPanelClassName, panelClassName } from "../config";
import { MiniMetric, PageHeader, StatTile } from "../dashboard-shared";

export function RuntimeView(props: {
  adapters: AdapterDiscovery[];
  agentMap: Map<string, OrgAgent>;
  averageUtilization: number;
  missingAdapterCount: number;
  partialAdapterCount: number;
  readyAdapterCount: number;
  runtimeSpendToday: number;
  sortedTraffic: DashboardData["traffic"];
}) {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Runtime"
        title="Track agent throughput and integration readiness."
        description="This surface is for operational visibility: who is busy, what it costs, and which runtimes are ready to execute."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={<Banknote className="h-4 w-4" />}
          label="Cost today"
          value={formatCurrency(props.runtimeSpendToday)}
          hint="Sum of today&apos;s tracked agent burn"
        />
        <StatTile
          icon={<Gauge className="h-4 w-4" />}
          label="Avg utilization"
          value={`${props.averageUtilization}%`}
          hint="Across all traffic snapshots"
        />
        <StatTile
          icon={<Bot className="h-4 w-4" />}
          label="Ready adapters"
          value={String(props.readyAdapterCount)}
          hint={`${props.partialAdapterCount} partial, ${props.missingAdapterCount} missing`}
        />
        <StatTile
          icon={<Layers3 className="h-4 w-4" />}
          label="Tracked agents"
          value={String(props.sortedTraffic.length)}
          hint="Roles reporting utilization and cost"
        />
      </div>

      <div className="grid gap-4 2xl:grid-cols-[0.92fr,1.08fr]">
        <Card className={panelClassName}>
          <CardHeader>
            <CardTitle className="font-display text-xl text-white">
              Agent traffic and cost
            </CardTitle>
            <CardDescription>
              Throughput, concurrent threads, escalations, and spend by role.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {props.sortedTraffic.map((snapshot) => {
              const agent = props.agentMap.get(snapshot.agentId);

              return (
                <div key={snapshot.id} className={cn(insetPanelClassName, "p-4")}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-lg font-medium text-white">
                        {agent?.title ?? "Unknown role"}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {agent?.name ?? "Unknown agent"}
                      </div>
                    </div>
                    <div className="rounded-full border border-white/10 px-3 py-1 text-sm text-muted-foreground">
                      {snapshot.utilization}% utilized
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <MiniMetric label="Completed" value={String(snapshot.completedTasks)} />
                    <MiniMetric label="Threads" value={String(snapshot.activeThreads)} />
                    <MiniMetric label="Escalations" value={String(snapshot.inboxEscalations)} />
                    <MiniMetric
                      label="Cost Today"
                      value={formatCurrency(snapshot.costTodayUsd)}
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    <Gauge className="h-3.5 w-3.5" />
                    Last update {formatDateTime(snapshot.lastUpdate)}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className={panelClassName}>
          <CardHeader>
            <CardTitle className="font-display text-xl text-white">
              Adapter inventory
            </CardTitle>
            <CardDescription>
              Integration packages stay isolated from app code so vendors can evolve
              without forcing app-layer rewrites.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {props.adapters.map((adapter) => (
              <AdapterCard key={adapter.kind} adapter={adapter} />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
