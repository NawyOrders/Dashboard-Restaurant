import { canAny, isOwner, PERMISSIONS, type PermissionKey } from './authz'

// Every screen behind a navigation entry. The access row below is the single
// source of truth: the sidebar asks it whether to offer the entry, and the page
// asks it whether to render, so an entry can never be visible while its own
// page refuses.
export type PageKey =
  | 'home'
  | 'orders'
  | 'menu'
  | 'offers'
  | 'coupons'
  | 'loyalty'
  | 'branches'
  | 'payments'
  | 'staff'
  | 'roles'
  | 'reports'
  | 'settings'

type PageAccess = { permissions: PermissionKey[]; ownerOnly?: boolean }

export const PAGE_ACCESS: Record<PageKey, PageAccess> = {
  home: { permissions: [] },
  orders: { permissions: [PERMISSIONS.ordersView] },
  // The menu page also carries the categories and add-ons tabs, which filter
  // themselves by menu.edit.
  menu: { permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit] },
  offers: { permissions: [PERMISSIONS.offersView, PERMISSIONS.offersManage] },
  coupons: { permissions: [PERMISSIONS.offersManage] },
  loyalty: { permissions: [], ownerOnly: true },
  branches: { permissions: [PERMISSIONS.branchesView, PERMISSIONS.branchesManage] },
  // Payment methods are read and written through the restaurant settings
  // endpoints. The live API answers 403 to a manager holding only
  // restaurant.settings.view (verified against the live tenant), so manage is the key that
  // matches the server; view alone would offer a page that cannot load.
  payments: { permissions: [PERMISSIONS.restaurantSettingsManage] },
  staff: { permissions: [], ownerOnly: true },
  roles: { permissions: [PERMISSIONS.rolesView, PERMISSIONS.rolesManage] },
  reports: {
    permissions: [PERMISSIONS.reportsFinancialView, PERMISSIONS.reportsBranchView, PERMISSIONS.reportsOperationalView],
  },
  settings: { permissions: [PERMISSIONS.restaurantSettingsView, PERMISSIONS.restaurantSettingsManage] },
}

export function canOpenPage(
  page: PageKey,
  permissions: readonly string[] | null | undefined,
  roles: readonly string[] | null | undefined = [],
): boolean {
  const access = PAGE_ACCESS[page]
  if (access.ownerOnly) return isOwner(roles)
  return access.permissions.length === 0 || canAny(permissions, ...access.permissions)
}
