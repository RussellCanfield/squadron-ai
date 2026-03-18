import type { GoalFormState, GoalValidationResult } from "./types";

export function validateGoalForm(form: GoalFormState): GoalValidationResult {
  const errors: GoalValidationResult["errors"] = {};
  const budgetCapUsd = Number(form.budgetCapUsd);

  if (form.title.trim().length < 6) {
    errors.title = "Use a clearer objective title.";
  }

  if (form.description.trim().length < 20) {
    errors.description = "Add enough detail for the squad to plan the work.";
  }

  if (form.targetMetric.trim().length < 5) {
    errors.targetMetric = "Set a concrete target metric or milestone.";
  }

  if (!Number.isFinite(budgetCapUsd) || budgetCapUsd <= 0) {
    errors.budgetCapUsd = "Enter a valid budget cap.";
  }

  return {
    errors,
    isValid: Object.keys(errors).length === 0,
  };
}
