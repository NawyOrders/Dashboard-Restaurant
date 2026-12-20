import { isLoyaltyOwner } from '../api/loyalty'
import { canAny, PERMISSIONS, type PermissionKey } from '../authz'
import type { Lang } from '../i18n'
import { loyaltyCopy } from './loyaltyText'
import { manageCopy } from './text'
import { dailyOffersCopy } from './dailyOffersText'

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
  // One menu entry: items, categories and add-ons are sections of this page
  {
    path: '/manage/menu',
    title: (lang) => manageCopy[lang].menu.title,
    subtitle: (lang) => manageCopy[lang].menu.subtitle,
    permissions: [PERMISSIONS.menuView, PERMISSIONS.menuEdit],
  },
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
    path: '/manage/daily-offers',
    title: (lang) => dailyOffersCopy[lang].title,
    subtitle: (lang) => dailyOffersCopy[lang].subtitle,
    permissions: [PERMISSIONS.offersManage],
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
