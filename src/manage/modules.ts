import { PERMISSIONS, type PermissionKey } from '../authz'
import { canOpenPage, type PageKey } from '../pageAccess'
import type { Lang } from '../i18n'
import { loyaltyCopy } from './loyaltyText'
import { manageCopy } from './text'

export type ManageModule = {
  path: string
  // The page this entry opens; its access row decides whether the entry exists
  page: PageKey
  title: (lang: Lang) => string
  subtitle: (lang: Lang) => string
  permissions: PermissionKey[]
  // Visible to the restaurant owner only
  ownerOnly?: boolean
  // Reached from inside another module, so it is not listed on its own
  hidden?: boolean
}

export function canOpenModule(module: ManageModule, permissions: readonly string[], roles: readonly string[] = []): boolean {
  return canOpenPage(module.page, permissions, roles)
}

// Ordered by operational priority for the sidebar management navigation.
export const MANAGE_MODULES: ManageModule[] = [
  // Menu management is the menu page itself now (items, categories, add-ons tabs),
  // so only the hidden section entries below remain for the tab bar.
  {
    path: '/manage/menu-items',
    page: 'menu',
    title: (lang) => manageCopy[lang].items.title,
    subtitle: (lang) => manageCopy[lang].items.subtitle,
    permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/categories',
    page: 'menu',
    title: (lang) => manageCopy[lang].categories.title,
    subtitle: (lang) => manageCopy[lang].categories.subtitle,
    permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/addons',
    page: 'menu',
    title: (lang) => manageCopy[lang].addons.title,
    subtitle: (lang) => manageCopy[lang].addons.subtitle,
    permissions: [PERMISSIONS.menuEdit],
    hidden: true,
  },
  {
    path: '/manage/offers',
    page: 'offers',
    title: (lang) => manageCopy[lang].offers.title,
    subtitle: (lang) => manageCopy[lang].offers.subtitle,
    permissions: [PERMISSIONS.offersView, PERMISSIONS.offersManage],
  },
  {
    path: '/manage/coupons',
    page: 'coupons',
    title: (lang) => manageCopy[lang].coupons.title,
    subtitle: (lang) => manageCopy[lang].coupons.subtitle,
    permissions: [PERMISSIONS.offersManage],
  },
  {
    path: '/manage/loyalty',
    page: 'loyalty',
    title: (lang) => loyaltyCopy[lang].title,
    subtitle: (lang) => loyaltyCopy[lang].subtitle,
    permissions: [],
    ownerOnly: true,
  },
  {
    path: '/manage/branches',
    page: 'branches',
    title: (lang) => manageCopy[lang].branches.title,
    subtitle: (lang) => manageCopy[lang].branches.subtitle,
    permissions: [PERMISSIONS.branchesView, PERMISSIONS.branchesManage],
  },
  {
    path: '/manage/payments',
    page: 'payments',
    title: (lang) => manageCopy[lang].payments.title,
    subtitle: (lang) => manageCopy[lang].payments.subtitle,
    permissions: [PERMISSIONS.restaurantSettingsView, PERMISSIONS.restaurantSettingsManage],
  },
  {
    path: '/manage/staff',
    page: 'staff',
    title: (lang) => manageCopy[lang].staff.title,
    subtitle: (lang) => manageCopy[lang].staff.subtitle,
    permissions: [],
    ownerOnly: true,
  },
  {
    path: '/manage/roles',
    page: 'roles',
    title: (lang) => manageCopy[lang].roles.title,
    subtitle: (lang) => manageCopy[lang].roles.subtitle,
    permissions: [PERMISSIONS.rolesView, PERMISSIONS.rolesManage],
  },
]

// Which pages the sidebar may offer, from the same permission keys each page
// checks for itself. An empty list means the page needs no permission.
// The main navigation sections read the same access rows as their pages.
export const SECTION_PAGES = {
  home: 'home',
  orders: 'orders',
  menu: 'menu',
  reports: 'reports',
  settings: 'settings',
} as const satisfies Record<string, PageKey>

export function canOpenSection(
  section: keyof typeof SECTION_PAGES,
  permissions: readonly string[],
  roles: readonly string[] = [],
): boolean {
  return canOpenPage(SECTION_PAGES[section], permissions, roles)
}
