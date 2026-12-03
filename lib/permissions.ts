import type { Role, WorkflowAction, WorkflowStep } from "./types";

/**
 * Role-based access control rules for WebIntentOS workflow actions.
 * - viewer: can navigate, filter, open_record (own records only), summarize (own records only); cannot export
 * - admin: full access to all whitelisted actions and all records
 */
const ROLE_PERMISSIONS: Record<Role, readonly WorkflowAction[]> = {
  viewer: ["navigate", "filter", "open_record", "summarize"],
  admin: ["navigate", "filter", "open_record", "export", "summarize"],
};

export interface PermissionCheckResult {
  allowed: boolean;
  reason: string;
}

/**
 * Checks whether the active role is permitted to execute a given workflow step.
 * Returns friendly, plain-English permission messages.
 */
export function checkStepPermission(
  role: Role,
  step: Pick<WorkflowStep, "action" | "label">
): PermissionCheckResult {
  const allowedActions = ROLE_PERMISSIONS[role];
  if (allowedActions.includes(step.action)) {
    return {
      allowed: true,
      reason: `Allowed for ${role}.`,
    };
  }

  if (step.action === "export") {
    return {
      allowed: false,
      reason: "You don't have permission to export. Ask an admin.",
    };
  }

  return {
    allowed: false,
    reason: `You don't have permission to run this action. Ask an admin.`,
  };
}
