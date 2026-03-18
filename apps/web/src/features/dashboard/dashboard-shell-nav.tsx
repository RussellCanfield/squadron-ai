import type { CompanySummary } from "@squadron/shared";
import { Gauge } from "lucide-react";
import squadronLogo from "@/assets/squadron-logo.webp";
import { cn, formatCurrency } from "@/lib/utils";
import { selectClassName } from "./config";
import type { AppView, NavItem } from "./types";

export function AppShellNav(props: {
  activeView: AppView;
  companyBudgetUsd: number;
  companyName: string;
  companies: CompanySummary[];
  error: string | null;
  isLiveSyncConnected: boolean;
  isPending: boolean;
  navItems: NavItem[];
  onCompanyChange: (companyId: string) => void;
  onViewChange: (view: AppView) => void;
  selectedCompanyId: string;
  tagline: string;
}) {
  const navGroups: Array<NavItem["group"]> = ["Overview", "Work", "Squad"];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto rounded-[32px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,18,25,0.9),rgba(6,11,16,0.82))] px-4 py-5 shadow-panel backdrop-blur">
      <div className="flex flex-col items-center text-center">
        <img
          src={squadronLogo}
          alt="Squadron AI"
          className="h-24 w-auto object-contain"
        />
        <div className="mt-3 space-y-1.5">
          <h1 className="font-display text-[2rem] tracking-tight text-white">{props.companyName}</h1>
          <p className="text-sm leading-6 text-white/64">{props.tagline}</p>
        </div>
      </div>

      <div className="mt-5">
        <div className="text-[11px] uppercase tracking-[0.24em] text-white/40">
          Squad
        </div>
        <select
          className={cn(selectClassName, "mt-2 w-full border-white/10 bg-white/[0.03]")}
          value={props.selectedCompanyId}
          onChange={(event) => props.onCompanyChange(event.target.value)}
        >
          {props.companies.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </select>
      </div>

      {props.error ? (
        <div className="mt-4 rounded-2xl border border-rose-400/35 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
          {props.error}
        </div>
      ) : null}

      <nav className="mt-5 space-y-5">
        {navGroups.map((group) => (
          <div key={group}>
            <div className="border-b border-white/8 pb-2 text-[11px] uppercase tracking-[0.24em] text-white/34">
              {group}
            </div>
            <div className="mt-2 space-y-1">
              {props.navItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const active = item.id === props.activeView;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition",
                        active ? "bg-white/[0.05]" : "hover:bg-white/[0.03]",
                      )}
                      onClick={() => props.onViewChange(item.id)}
                    >
                      <div
                        className={cn(
                          "text-white/44 transition",
                          active ? "text-primary" : "group-hover:text-white/68",
                        )}
                      >
                        {item.icon}
                      </div>
                      <div
                        className={cn(
                          "min-w-0 flex-1 text-sm",
                          active ? "text-white" : "text-white/68",
                        )}
                      >
                        {item.label}
                      </div>
                      {item.count ? (
                        <div
                          className={cn(
                            "text-xs uppercase tracking-[0.18em]",
                            active ? "text-white/72" : "text-white/36",
                          )}
                        >
                          {item.count}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-auto border-t border-white/8 pt-4">
        <div className="flex items-center gap-2 text-sm text-white/72">
          <Gauge className="h-4 w-4 text-primary" />
          {props.isPending
            ? "Refreshing dashboard..."
            : props.isLiveSyncConnected
              ? "Live sync connected"
              : "Reconnecting live sync..."}
        </div>
        <p className="mt-2 text-xs leading-5 text-white/48">
          {formatCurrency(props.companyBudgetUsd)} monthly operating budget
        </p>
      </div>
    </div>
  );
}
