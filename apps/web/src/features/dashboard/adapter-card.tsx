import type { AdapterDiscovery } from "@squadron/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { insetPanelClassName } from "./config";

function adapterGuideField(label: string, value: string) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground/70">
        {label}
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{value}</p>
    </div>
  );
}

export function AdapterCard(props: { adapter: AdapterDiscovery }) {
  return (
    <div className={cn(insetPanelClassName, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-lg font-medium text-white">{props.adapter.label}</div>
          <div className="text-sm text-muted-foreground">{props.adapter.command}</div>
        </div>
        <Badge
          className={cn(
            "capitalize",
            props.adapter.status === "ready"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100"
              : props.adapter.status === "partial"
                ? "border-amber-400/30 bg-amber-400/10 text-amber-50"
                : "border-rose-500/30 bg-rose-500/10 text-rose-100",
          )}
        >
          {props.adapter.status}
        </Badge>
      </div>
      <div className="mt-3 text-sm text-muted-foreground">{props.adapter.notes}</div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Badge variant="outline" className="capitalize">
          {props.adapter.executionMode}
        </Badge>
        <Badge variant="outline">{props.adapter.version ?? "Not detected"}</Badge>
      </div>
      <details className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <summary className="cursor-pointer list-none text-sm font-medium text-white">
          Invocation guide
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {adapterGuideField("Summary", props.adapter.guide.summary)}
            {adapterGuideField("Prompt Passing", props.adapter.guide.promptPassing)}
            {adapterGuideField("System Prompting", props.adapter.guide.systemPrompting)}
            {adapterGuideField("Directory Access", props.adapter.guide.directoryAccess)}
            {adapterGuideField("Permissions", props.adapter.guide.permissions)}
            {adapterGuideField("Skills", props.adapter.guide.skills)}
          </div>
          {adapterGuideField("Config", props.adapter.guide.configLocation)}
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground/70">
              Command Examples
            </div>
            <div className="space-y-3">
              {props.adapter.guide.examples.map((example) => (
                <div
                  key={example.label}
                  className="rounded-2xl border border-white/10 bg-black/20 p-3"
                >
                  <div className="mb-2 text-sm font-medium text-white">{example.label}</div>
                  <code className="block overflow-x-auto whitespace-pre-wrap break-all text-xs leading-6 text-sky-100">
                    {example.command}
                  </code>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground/70">
              Sources
            </div>
            <div className="space-y-2">
              {props.adapter.guide.docs.map((doc) => (
                <div
                  key={`${props.adapter.kind}-${doc.label}`}
                  className="rounded-2xl border border-white/10 bg-black/20 p-3 text-sm text-muted-foreground"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {doc.url ? (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-white underline decoration-white/20 underline-offset-4 transition hover:decoration-white/70"
                      >
                        {doc.label}
                      </a>
                    ) : (
                      <span className="font-medium text-white">{doc.label}</span>
                    )}
                    <Badge variant="outline" className="capitalize">
                      {doc.sourceType.replace("-", " ")}
                    </Badge>
                  </div>
                  {doc.note ? (
                    <p className="mt-2 leading-6 text-muted-foreground">{doc.note}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
