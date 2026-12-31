import { isLoyaltyOwner } from '../api/loyalty'
import { canAny, PERMISSIONS, type PermissionKey } from '../authz'
import type { Lang } from '../i18n'
import { loyaltyCopy } from './loyaltyText'
import { manageCopy } from './text'

export type ManageModule = {
  path: string
  title: (lang: Lang) => string
  subtitle: (lang: Lang) => string
  permissions: PermissionKey[]
  // Visible to the restaurant owner only
  ownerOnly?: boolean
  // Reached from inside another module, so it is not listed on its own
  hidden?: boolean
}

export function canOpenModule(module: ManageModule, permissions: readonly string[], roles: readonly string[] = []): boolean {
  return module.ownerOnly ? isLoyaltyOwner(roles) : canAny(permissions, ...module.permissions)
}

// Ordered by operational priority for the sidebar management navigation.
export const MANAGE_MODULES: ManageModule[] = [
  // Menu management is the menu page itself now (items, categories, add-ons tabs),
  // so only the hidden section entries below remain for the tab bar.
  {
    path: '/manage/menu-items',
    title: (lang) => manageCopy[lang].items.title,
    subtitle: (lang) => manageCopy[lang].items.subtitle,
    permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/categories',
    title: (lang) => manageCopy[lang].categories.title,
    subtitle: (lang) => manageCopy[lang].categories.subtitle,
    permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/addons',
    title: (lang) => manageCopy[lang].addons.title,
    subtitle: (lang) => manageCopy[lang].addons.subtitle,
    permissions: [PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/offers',
    title: (lang) => manageCopy[lang].offers.title,
    subtitle: (lang) => manageCopy[lang].offers.subtitle,
    permissions: [PERMISSIONS.offersView, PERMISSIONS.offersManage],
  },
  {
    path: '/manage/coupons',
    title: (lang) => manageCopy[lang].coupons.title,
    subtitle: (lang) => manageCopy[lang].coupons.subtitle,
    permissions: [PERMISSIONS.offersManage],
  },
  {
    path: '/manage/loyalty',
    title: (lang) => loyaltyCopy[lang].title,
    subtitle: (lang) => loyaltyCopy[lang].subtitle,
    permissions: [],
    ownerOnly: true,
  },
  {
    path: '/manage/branches',
    title: (lang) => manageCopy[lang].branches.title,
    subtitle: (lang) => manageCopy[lang].branches.subtitle,
    permissions: [PERMISSIONS.branchesView, PERMISSIONS.branchesManage],
  },
  {
    path: '/manage/payments',
    title: (lang) => manageCopy[lang].payments.title,
    subtitle: (lang) => manageCopy[lang].payments.subtitle,
    permissions: [PERMISSIONS.restaurantSettingsView, PERMISSIONS.restaurantSettingsManage],
  },
  {
    path: '/manage/staff',
    title: (lang) => manageCopy[lang].staff.title,
    subtitle: (lang) => manageCopy[lang].staff.subtitle,
    permissions: [],
    ownerOnly: true,
  },
  {
    path: '/manage/roles',
    title: (lang) => manageCopy[lang].roles.title,
    subtitle: (lang) => manageCopy[lang].roles.subtitle,
    permissions: [PERMISSIONS.rolesView, PERMISSIONS.rolesManage],
  },
]

// Which pages the sidebar may offer, from the same permission keys each page
// checks for itself. An empty list means the page needs no permission.
export const SECTION_PERMISSIONS: Record<'home' | 'orders' | 'menu' | 'reports' | 'settings', PermissionKey[]> = {
  home: [],
  orders: [PERMISSIONS.ordersView],
  menu: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
  reports: [PERMISSIONS.reportsFinancialView, PERMISSIONS.reportsBranchView, PERMISSIONS.reportsOperationalView],
  settings: [PERMISSIONS.restaurantSettingsView, PERMISSIONS.restaurantSettingsManage],
}

export function canOpenSection(
  section: 'home' | 'orders' | 'menu' | 'reports' | 'settings',
  permissions: readonly string[],
): boolean {
  const required = SECTION_PERMISSIONS[section]
  return required.length === 0 || canAny(permissions, ...required)
}
