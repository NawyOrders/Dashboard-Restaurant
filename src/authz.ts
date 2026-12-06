// RBAC permission keys from the API reference (section 5
export const PERMISSIONS = {
  ordersView: 'orders.view',
  ordersReceive: 'orders.receive',
  ordersAccept: 'orders.accept',
  ordersReject: 'orders.reject',
  ordersStatusUpdate: 'orders.status.update',
  ordersCancel: 'orders.cancel',
  paymentsView: 'payments.view',
  paymentsProofConfirm: 'payments.proof.confirm',
  paymentsProofReject: 'payments.proof.reject',
  menuView: 'menu.view',
  menuEdit: 'menu.edit',
  menuAvailability: 'menu.availability',
  offersView: 'offers.view',
  offersManage: 'offers.manage',
  couponsView: 'coupons.view',
  couponsManage: 'coupons.manage',
  staffView: 'staff.view',
  staffManage: 'staff.manage',
  rolesView: 'roles.view',
  rolesManage: 'roles.manage',
  subscriptionView: 'subscription.view',
  subscriptionManage: 'subscription.manage',
  branchesView: 'branches.view',
  branchesManage: 'branches.manage',
  restaurantSettingsView: 'restaurant.settings.view',
  restaurantSettingsManage: 'restaurant.settings.manage',
  reportsFinancialView: 'reports.financial.view',
  reportsBranchView: 'reports.branch.view',
  reportsOperationalView: 'reports.operational.view',
  auditView: 'audit.view',
} as const

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const OWNER_ROLES: readonly string[] = ['Owner', 'RestaurantOwner']

/** True when the session holds the restaurant owner role. */
export function isOwner(roles: readonly string[] | null | undefined): boolean {
  return Array.isArray(roles) && roles.some((role) => OWNER_ROLES.includes(role))
}

/** True when the session's permission list contains the key. */
export function can(permissions: readonly string[] | null | undefined, key: PermissionKey): boolean {
  return Array.isArray(permissions) && permissions.includes(key)
}

/** True when the session holds at least one of the keys. */
export function canAny(permissions: readonly string[] | null | undefined, ...keys: PermissionKey[]): boolean {
  return keys.some((key) => can(permissions, key))
}

/** True when the permission list contains the key. */
export function hasPermission(permissions: readonly string[] | null | undefined, key: PermissionKey): boolean {
  return can(permissions, key)
}

/** True when at least one permission is held. */
export function hasAnyPermission(
  permissions: readonly string[] | null | undefined,
  keys: readonly PermissionKey[],
): boolean {
  return keys.some((key) => can(permissions, key))
}

/** True when every permission is held. */
export function hasAllPermissions(
  permissions: readonly string[] | null | undefined,
  keys: readonly PermissionKey[],
): boolean {
  return keys.every((key) => can(permissions, key))
}

/** Gate for a single action button or form control. */
export function canPerformAction(permissions: readonly string[] | null | undefined, key: PermissionKey): boolean {
  return can(permissions, key)
}
