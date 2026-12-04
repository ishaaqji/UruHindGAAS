import { forbidden } from '@gaas/shared';

export const BUILT_IN_ROLES = ['owner', 'admin', 'operator', 'viewer'] as const;
export type BuiltInRole = (typeof BUILT_IN_ROLES)[number];

/**
 * Permission codes are the contract between code and the `roles` /
 * `role_permissions` tables. Which role holds which permission is *data*
 * (seeded in db/schema.sql), so changing the matrix is a migration, not a
 * deploy.
 */
export const PERMISSIONS = [
  'org.manage',
  'agent.publish',
  'workflow.publish',
  'task.create',
  'task.read',
  'task.cancel',
  'approval.decide',
  'credential.manage',
  'knowledge.manage',
  'billing.manage',
  'audit.read',
  'lead.read',
  'lead.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Roles an admin may hand out through the API. Owner is never assignable. */
export const ASSIGNABLE_ROLES = ['admin', 'operator', 'viewer'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export function hasPermission(granted: readonly string[], permission: Permission): boolean {
  return granted.includes(permission);
}

export function requirePermission(granted: readonly string[], permission: Permission): void {
  if (!hasPermission(granted, permission)) {
    throw forbidden(`missing permission: ${permission}`, 'insufficient_permission');
  }
}
