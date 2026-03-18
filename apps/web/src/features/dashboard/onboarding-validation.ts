import { governanceModes } from "@squadron/shared";
import type {
  CompanyFormState,
  FounderFormState,
  OnboardingValidationResult,
} from "./types";

function isLengthBetween(value: string, min: number, max: number) {
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max;
}

function isValidCurrency(value: string, min: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max;
}

export function validateOnboardingForms(
  companyForm: CompanyFormState,
  founderForm: FounderFormState,
  allowedModels: string[],
): OnboardingValidationResult {
  const company: OnboardingValidationResult["company"] = {};
  const founder: OnboardingValidationResult["founder"] = {};

  if (!isLengthBetween(companyForm.name, 2, 80)) {
    company.name = "Use 2 to 80 characters.";
  }

  if (!isLengthBetween(companyForm.tagline, 2, 160)) {
    company.tagline = "Use 2 to 160 characters.";
  }

  if (!isLengthBetween(companyForm.mission, 20, 1200)) {
    company.mission = "Use 20 to 1200 characters.";
  }

  if (!governanceModes.includes(companyForm.governanceMode)) {
    company.governanceMode = "Select a governance mode.";
  }

  if (!isValidCurrency(companyForm.monthlyBudgetUsd, 1, 10_000_000)) {
    company.monthlyBudgetUsd = "Enter a valid monthly budget.";
  }

  if (!isLengthBetween(founderForm.name, 2, 80)) {
    founder.name = "Use 2 to 80 characters.";
  }

  if (!isLengthBetween(founderForm.title, 2, 80)) {
    founder.title = "Use 2 to 80 characters.";
  }

  if (!isLengthBetween(founderForm.department, 2, 80)) {
    founder.department = "Use 2 to 80 characters.";
  }

  if (!isLengthBetween(founderForm.roleSummary, 10, 400)) {
    founder.roleSummary = "Use 10 to 400 characters.";
  }

  if (!isValidCurrency(founderForm.budgetMonthlyUsd, 1, 500_000)) {
    founder.budgetMonthlyUsd = "Enter a valid monthly budget.";
  }

  if (!["review-required", "balanced", "high"].includes(founderForm.autonomy)) {
    founder.autonomy = "Select a valid autonomy level.";
  }

  const trimmedModel = founderForm.model.trim();

  if (allowedModels.length > 0) {
    if (!allowedModels.includes(trimmedModel)) {
      founder.model = "Select a model from this adapter.";
    }
  } else if (!isLengthBetween(trimmedModel, 2, 80)) {
    founder.model = "Enter a model for this adapter.";
  }

  return {
    company,
    founder,
    isValid: Object.keys(company).length === 0 && Object.keys(founder).length === 0,
  };
}
