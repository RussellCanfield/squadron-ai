import { Fragment, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type {
  AdapterDiscovery,
  AdapterKind,
  CompanyOnboardingDraft,
  OnboardingChatMessage,
} from "@squadron/shared";
import { governanceModeDescriptions } from "@squadron/shared";
import { ArrowRight, ChevronRight } from "lucide-react";
import squadronLogo from "@/assets/squadron-logo.webp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { governanceModeMeta, selectClassName } from "../config";
import type {
  BusyAction,
  CompanyFormState,
  FounderFormState,
  OnboardingValidationResult,
  OnboardingStep,
} from "../types";

function FieldError(props: { message?: string }) {
  if (!props.message) {
    return null;
  }

  return <p className="text-xs text-rose-200/90">{props.message}</p>;
}

export function CompanyCreationView(props: {
  adapters: AdapterDiscovery[];
  busyAction: BusyAction;
  companyForm: CompanyFormState;
  error: string | null;
  founderForm: FounderFormState;
  isAdapterLoading: boolean;
  onboardingDraft: CompanyOnboardingDraft | null;
  onboardingInput: string;
  onboardingMessages: OnboardingChatMessage[];
  onboardingStep: OnboardingStep;
  onCompanyApprove: () => void;
  onOnboardingAdapterContinue: () => void;
  onOnboardingAdapterSelect: (kind: AdapterKind) => void;
  onOnboardingBack: () => void;
  onOnboardingInputChange: (value: string) => void;
  onOnboardingRetryAdapters: () => void;
  onOnboardingSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onOnboardingWelcomeNext: () => void;
  selectedAdapterKind: AdapterKind | null;
  selectedAdapterModels: string[];
  setCompanyForm: Dispatch<SetStateAction<CompanyFormState>>;
  setFounderForm: Dispatch<SetStateAction<FounderFormState>>;
  validation: OnboardingValidationResult;
}) {
  const isGeneratingDraft = props.busyAction === "onboarding-draft";
  const isCommittingDraft = props.busyAction === "onboarding-commit";
  const readyAdapters = props.adapters.filter((adapter) => adapter.status === "ready");
  const selectedAdapter =
    readyAdapters.find((adapter) => adapter.kind === props.selectedAdapterKind) ?? null;
  const currentStepIndex =
    props.onboardingStep === "welcome"
      ? 0
      : props.onboardingStep === "build-company"
        ? 2
        : 1;
  const stepItems = ["Welcome", "Adapter", "Build"];
  const selectedAdapterLabel = selectedAdapter?.label ?? "Adapter";
  const heroSubtitle =
    props.onboardingStep === "build-company"
      ? "Describe the squad. Review the draft."
      : "Pick an adapter. Describe the squad. Approve the draft.";
  const assistantMessages = props.onboardingMessages.filter((message) => message.role === "assistant");
  const latestAssistantMessage = assistantMessages.at(-1) ?? null;
  const visibleDraft = !isGeneratingDraft ? props.onboardingDraft : null;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[1520px] items-center justify-center px-4 py-4 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
      <div className="relative z-10 w-full max-w-[760px]">
        <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[34px] border border-white/10 bg-[linear-gradient(180deg,rgba(7,12,18,0.78),rgba(6,10,16,0.66))] px-6 py-6 shadow-[0_30px_120px_rgba(0,0,0,0.28)] backdrop-blur-2xl sm:max-h-[calc(100dvh-3rem)] sm:px-10 sm:py-8">
          <div className="flex flex-col items-center text-center">
            <img
              src={squadronLogo}
              alt="Squadron AI"
              className="h-32 w-auto object-contain sm:h-36"
            />

            <h1 className="mt-4 font-display text-4xl tracking-[-0.05em] text-white sm:mt-5 sm:text-5xl lg:text-6xl">
              Build the squad.
            </h1>

            <p className="mt-3 max-w-md text-sm leading-6 text-white/54 sm:text-base">
              {heroSubtitle}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] uppercase tracking-[0.24em] text-white/34">
              {stepItems.map((step, index) => (
                <Fragment key={step}>
                  <span
                    className={cn(
                      index === currentStepIndex
                        ? "text-white"
                        : index < currentStepIndex
                          ? "text-primary/80"
                          : "text-white/28",
                    )}
                  >
                    {step}
                  </span>
                  {index < stepItems.length - 1 ? (
                    <ChevronRight className="h-3.5 w-3.5 text-white/20" />
                  ) : null}
                </Fragment>
              ))}
            </div>
          </div>

          <div className="mt-8 min-h-0">
            {props.onboardingStep === "welcome" ? (
              <div className="mx-auto flex max-w-[520px] min-h-[380px] flex-col items-center justify-center text-center sm:min-h-[420px]">
                <h2 className="font-display text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                  Start your first squad.
                </h2>
                <div className="mt-8">
                  <Button
                    size="lg"
                    className="min-w-[190px]"
                    onClick={props.onOnboardingWelcomeNext}
                    type="button"
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : null}

            {props.onboardingStep === "discovering-adapters" ? (
              <div className="mx-auto flex max-w-[520px] min-h-[380px] flex-col items-center justify-center text-center sm:min-h-[420px]">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <div className="absolute inset-0 rounded-full border border-primary/20" />
                  <div className="absolute inset-2 rounded-full border border-primary/18" />
                  <div className="absolute h-10 w-10 animate-pulse rounded-full bg-primary/20 blur-xl" />
                  <div className="relative h-3.5 w-3.5 rounded-full bg-primary" />
                </div>
                <h2 className="mt-6 font-display text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                  Searching for adapters
                </h2>
                <div className="mt-6 flex items-center justify-center gap-3 text-xs uppercase tracking-[0.22em] text-white/36">
                  <span>CLIs</span>
                  <span className="h-px w-6 bg-white/12" />
                  <span>Readiness</span>
                  <span className="h-px w-6 bg-white/12" />
                  <span>Build flow</span>
                </div>
                <div className="mt-8">
                  <Button
                    variant="ghost"
                    className="text-white/54 hover:text-white"
                    onClick={props.onOnboardingBack}
                    type="button"
                  >
                    Back
                  </Button>
                </div>
              </div>
            ) : null}

            {props.onboardingStep === "select-adapter" ? (
              <div className="mx-auto flex max-w-[640px] min-h-[380px] flex-col justify-center sm:min-h-[420px]">
                <div className="text-center">
                  <h2 className="font-display text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                    Choose an adapter
                  </h2>
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {readyAdapters.map((adapter) => (
                    <button
                      key={adapter.kind}
                      className={cn(
                        "rounded-[24px] border px-5 py-5 text-left transition",
                        props.selectedAdapterKind === adapter.kind
                          ? "border-primary/45 bg-primary/[0.08]"
                          : "border-white/10 bg-white/[0.03] hover:border-white/18 hover:bg-white/[0.04]",
                      )}
                      onClick={() => props.onOnboardingAdapterSelect(adapter.kind)}
                      type="button"
                    >
                      <div className="text-lg font-medium text-white">{adapter.label}</div>
                      <div className="mt-2 text-xs uppercase tracking-[0.2em] text-white/34">
                        {adapter.version ?? adapter.command}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    variant="ghost"
                    className="text-white/54 hover:text-white"
                    onClick={props.onOnboardingBack}
                    type="button"
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    disabled={!props.selectedAdapterKind}
                    className="min-w-[190px]"
                    onClick={props.onOnboardingAdapterContinue}
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : null}

            {props.onboardingStep === "adapter-error" ? (
              <div className="mx-auto flex max-w-[560px] min-h-[380px] flex-col items-center justify-center text-center sm:min-h-[420px]">
                <h2 className="font-display text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                  No adapter found.
                </h2>
                <div className="mt-6 grid w-full gap-2 text-left">
                  {props.adapters.map((adapter) => (
                    <div
                      key={adapter.kind}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4"
                    >
                      <span className="text-sm text-white">{adapter.label}</span>
                      <span className="text-[11px] uppercase tracking-[0.2em] text-white/34">
                        {adapter.status}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    variant="ghost"
                    className="text-white/54 hover:text-white"
                    onClick={props.onOnboardingBack}
                    type="button"
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    className="min-w-[190px]"
                    onClick={props.onOnboardingRetryAdapters}
                    disabled={props.isAdapterLoading}
                  >
                    {props.isAdapterLoading ? "Rescanning..." : "Rescan"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : null}

            {props.onboardingStep === "build-company" ? (
              <div className="mx-auto flex max-w-[620px] flex-col">
                <div className="text-center">
                  <div className="text-[11px] uppercase tracking-[0.24em] text-primary/80">
                    Adapter
                  </div>
                  <div className="mt-2 text-base text-white/72">{selectedAdapterLabel}</div>
                  {selectedAdapter?.version ? (
                    <div className="mt-1 text-xs uppercase tracking-[0.18em] text-white/34">
                      {selectedAdapter.version}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 text-center">
                  <h2 className="font-display text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                    Describe the squad
                  </h2>
                </div>

                {latestAssistantMessage ? (
                  <p className="mt-6 text-sm leading-7 text-white/50">
                    {latestAssistantMessage.content}
                  </p>
                ) : null}

                <form className="mt-6 space-y-4" onSubmit={props.onOnboardingSubmit}>
                  <Textarea
                    rows={4}
                    value={props.onboardingInput}
                    onChange={(event) => props.onOnboardingInputChange(event.target.value)}
                    placeholder="Build a squad for freight ops. Keep it lean. Make the lead hands-on."
                    className="min-h-[132px] rounded-[26px] border-white/10 bg-black/20 px-5 py-4 text-base placeholder:text-white/24 focus:border-primary/70"
                    disabled={isGeneratingDraft || isCommittingDraft}
                  />

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Button
                      variant="ghost"
                      className="text-white/54 hover:text-white"
                      onClick={props.onOnboardingBack}
                      type="button"
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
                      size="lg"
                      disabled={!props.onboardingInput.trim() || isGeneratingDraft || isCommittingDraft}
                      className="min-w-[190px]"
                    >
                      {isGeneratingDraft
                        ? "Drafting squad..."
                        : props.onboardingDraft
                          ? "Refine squad"
                          : "Draft squad"}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </form>

                {visibleDraft ? (
                  <div className="mt-8 space-y-6 border-t border-white/10 pt-6">
                    {visibleDraft.warnings.length > 0 ? (
                      <div className="rounded-[22px] border border-amber-300/18 bg-amber-300/[0.06] px-4 py-4 text-sm leading-7 text-amber-100/88">
                        {visibleDraft.warnings.join(" ")}
                      </div>
                    ) : null}

                    <div className="space-y-4">
                      <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                        Squad
                      </div>

                      <label className="block space-y-2">
                        <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                          Squad name
                        </span>
                        <Input
                          value={props.companyForm.name}
                          onChange={(event) =>
                            props.setCompanyForm((current) => ({
                              ...current,
                              name: event.target.value,
                            }))
                          }
                          placeholder="Squad name"
                          className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                        />
                        <FieldError message={props.validation.company.name} />
                      </label>

                      <label className="block space-y-2">
                        <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                          Tagline
                        </span>
                        <Input
                          value={props.companyForm.tagline}
                          onChange={(event) =>
                            props.setCompanyForm((current) => ({
                              ...current,
                              tagline: event.target.value,
                            }))
                          }
                          placeholder="Short summary"
                          className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                        />
                        <FieldError message={props.validation.company.tagline} />
                      </label>

                      <label className="block space-y-2">
                        <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                          Mission
                        </span>
                        <Textarea
                          rows={5}
                          value={props.companyForm.mission}
                          onChange={(event) =>
                            props.setCompanyForm((current) => ({
                              ...current,
                              mission: event.target.value,
                            }))
                          }
                          placeholder="Mission"
                          className="min-h-[142px] rounded-2xl border-white/10 bg-black/20 px-4 py-4 placeholder:text-white/24 focus:border-primary/70"
                        />
                        <FieldError message={props.validation.company.mission} />
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Governance
                          </span>
                          <select
                            className={cn(
                              selectClassName,
                              "h-12 rounded-2xl border-white/10 bg-black/20 px-4 focus:border-primary/70",
                            )}
                            value={props.companyForm.governanceMode}
                            onChange={(event) =>
                              props.setCompanyForm((current) => ({
                                ...current,
                                governanceMode:
                                  event.target.value as CompanyFormState["governanceMode"],
                              }))
                            }
                          >
                            {governanceModeMeta.map((mode) => (
                              <option key={mode.id} value={mode.id}>
                                {mode.label}
                              </option>
                            ))}
                          </select>
                          <div className="text-xs leading-6 text-white/42">
                            {governanceModeDescriptions[props.companyForm.governanceMode]}
                          </div>
                          <FieldError message={props.validation.company.governanceMode} />
                        </label>

                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Monthly budget
                          </span>
                          <Input
                            type="number"
                            min="100"
                            step="100"
                            value={props.companyForm.monthlyBudgetUsd}
                            onChange={(event) =>
                              props.setCompanyForm((current) => ({
                                ...current,
                                monthlyBudgetUsd: event.target.value,
                              }))
                            }
                            placeholder="Budget"
                            className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                          />
                          <FieldError message={props.validation.company.monthlyBudgetUsd} />
                        </label>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                        Lead
                      </div>

                      <label className="block space-y-2">
                        <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                          Lead name
                        </span>
                        <Input
                          value={props.founderForm.name}
                          onChange={(event) =>
                            props.setFounderForm((current) => ({
                              ...current,
                              name: event.target.value,
                            }))
                          }
                          placeholder="Lead name"
                          className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                        />
                        <FieldError message={props.validation.founder.name} />
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Title
                          </span>
                          <Input
                            value={props.founderForm.title}
                            onChange={(event) =>
                              props.setFounderForm((current) => ({
                                ...current,
                                title: event.target.value,
                              }))
                            }
                            placeholder="Title"
                            className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                          />
                          <FieldError message={props.validation.founder.title} />
                        </label>
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Department
                          </span>
                          <Input
                            value={props.founderForm.department}
                            onChange={(event) =>
                              props.setFounderForm((current) => ({
                                ...current,
                                department: event.target.value,
                              }))
                            }
                            placeholder="Department"
                            className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                          />
                          <FieldError message={props.validation.founder.department} />
                        </label>
                      </div>

                      <label className="block space-y-2">
                        <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                          Role summary
                        </span>
                        <Textarea
                          rows={4}
                          value={props.founderForm.roleSummary}
                          onChange={(event) =>
                            props.setFounderForm((current) => ({
                              ...current,
                              roleSummary: event.target.value,
                            }))
                          }
                          placeholder="Role summary"
                          className="min-h-[128px] rounded-2xl border-white/10 bg-black/20 px-4 py-4 placeholder:text-white/24 focus:border-primary/70"
                        />
                        <FieldError message={props.validation.founder.roleSummary} />
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Monthly budget
                          </span>
                          <Input
                            type="number"
                            min="1"
                            step="100"
                            value={props.founderForm.budgetMonthlyUsd}
                            onChange={(event) =>
                              props.setFounderForm((current) => ({
                                ...current,
                                budgetMonthlyUsd: event.target.value,
                              }))
                            }
                            placeholder="Monthly budget"
                            className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                          />
                          <FieldError message={props.validation.founder.budgetMonthlyUsd} />
                        </label>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Autonomy
                          </span>
                          <select
                            className={cn(
                              selectClassName,
                              "h-12 rounded-2xl border-white/10 bg-black/20 text-white",
                            )}
                            value={props.founderForm.autonomy}
                            onChange={(event) =>
                              props.setFounderForm((current) => ({
                                ...current,
                                autonomy: event.target.value as FounderFormState["autonomy"],
                              }))
                            }
                          >
                            <option value="review-required">Review required</option>
                            <option value="balanced">Balanced</option>
                            <option value="high">High autonomy</option>
                          </select>
                          <FieldError message={props.validation.founder.autonomy} />
                        </label>
                        <label className="block space-y-2">
                          <span className="text-[11px] uppercase tracking-[0.22em] text-white/34">
                            Model
                          </span>
                          {props.selectedAdapterModels.length > 0 ? (
                            <select
                              className={cn(
                                selectClassName,
                                "h-12 rounded-2xl border-white/10 bg-black/20 text-white",
                              )}
                              value={props.founderForm.model}
                              onChange={(event) =>
                                props.setFounderForm((current) => ({
                                  ...current,
                                  model: event.target.value,
                                }))
                              }
                            >
                              <option value="">Select model</option>
                              {props.selectedAdapterModels.map((model) => (
                                <option key={model} value={model}>
                                  {model}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Input
                              value={props.founderForm.model}
                              onChange={(event) =>
                                props.setFounderForm((current) => ({
                                  ...current,
                                  model: event.target.value,
                                }))
                              }
                              placeholder="Model"
                              className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 placeholder:text-white/24 focus:border-primary/70"
                            />
                          )}
                          <FieldError message={props.validation.founder.model} />
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <Button
                        type="button"
                        size="lg"
                        disabled={
                          isGeneratingDraft || isCommittingDraft || !props.validation.isValid
                        }
                        onClick={props.onCompanyApprove}
                        className="min-w-[190px]"
                      >
                        {isCommittingDraft ? "Creating squad..." : "Create squad"}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {props.error ? (
              <div className="mx-auto mt-8 max-w-[620px] rounded-2xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                {props.error}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
