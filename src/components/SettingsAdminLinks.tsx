import { canAny } from '../authz'
import type { Lang } from '../i18n'
import { ChevronLeftIcon, ChevronRightIcon, SlidersIcon, StoreIcon, WalletIcon } from '../icons'
import { MANAGE_MODULES } from '../manage/modules'

// Set-up pages that are changed rarely
export const SETTINGS_ADMIN_PATHS = ['/manage/branches', '/manage/payments', '/manage/roles'] as const

const ICONS: Record<string, typeof StoreIcon> = {
  '/manage/branches': StoreIcon,
  '/manage/payments': WalletIcon,
  '/manage/roles': SlidersIcon,
}

type Props = {
  lang: Lang
  dir: 'rtl' | 'ltr'
  permissions: readonly string[]
  onNavigate: (path: string) => void
  compact?: boolean
  title?: string
}

export function SettingsAdminLinks({ lang, dir, permissions, onNavigate, compact = false, title }: Props) {
  const Chevron = dir === 'rtl' ? ChevronLeftIcon : ChevronRightIcon
  const links = SETTINGS_ADMIN_PATHS.flatMap((path) => {
    const module = MANAGE_MODULES.find((item) => item.path === path)
    return module && canAny(permissions, ...module.permissions)
      ? [{ path, title: module.title(lang), subtitle: module.subtitle(lang) }]
      : []
  })
  if (links.length === 0) return null

  if (compact) {
    return (
      <section className="dashboard-panel overflow-hidden p-4">
        {title && <h2 className="mb-3 text-xs font-bold tracking-wide text-ink-500">{title}</h2>}
        <ul className="divide-y divide-line/70">
          {links.map((link) => {
            const Icon = ICONS[link.path] ?? StoreIcon
            return (
              <li key={link.path} className="py-1 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => onNavigate(link.path)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-start transition-colors hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold text-ink-900">{link.title}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-ink-500">{link.subtitle}</span>
                  </span>
                  <Chevron className="h-4 w-4 shrink-0 text-ink-500/70" />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    )
  }

  return (
    <ul className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {links.map((link) => {
        const Icon = ICONS[link.path] ?? StoreIcon
        return (
          <li key={link.path}>
            <button
              type="button"
              onClick={() => onNavigate(link.path)}
              className="dashboard-panel flex w-full items-center gap-3 p-4 text-start transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-[18px] w-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold text-ink-900">{link.title}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{link.subtitle}</span>
              </span>
              <Chevron className="h-4 w-4 shrink-0 text-ink-500/70" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
