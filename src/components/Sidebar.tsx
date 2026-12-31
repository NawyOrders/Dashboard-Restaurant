import { useEffect, useState } from 'react'
import type { T } from '../i18n'
import type { SectionKey } from '../types'
import {
  BowlIcon,
  ChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  ClockIcon,
  CoinsIcon,
  CupIcon,
  DotsIcon,
  GearIcon,
  HomeIcon,
  ReceiptIcon,
  SlidersIcon,
  StarIcon,
  StoreIcon,
  UsersIcon,
  UtensilsIcon,
  WalletIcon,
} from '../icons'
import { BrandLogo } from './BrandLogo'
import { BranchSelector } from '../branches/BranchSelector'

type Props = {
  t: T
  active: SectionKey
  isOpen: boolean
  showOpenToggle?: boolean
  canToggleOpen?: boolean
  togglePending?: boolean
  brandName: string
  brandLogoUrl?: string | null
  brandSub: string
  orderBadge: number
  unreadCount: number
  onToggleOpen: () => void
  onNavigate: (key: SectionKey) => void
  onOpenNotifications?: () => void
  quickLinks?: ReadonlyArray<QuickLink>
  quickLinksLabel?: string
  currentPath?: string
  onNavigatePath?: (path: string) => void
  // Sections the signed-in account may open; anything else is not offered
  sections?: readonly SectionKey[]
}

export type QuickLink = { path: string; label: string; alsoActiveOn?: readonly string[] }

const QUICK_LINK_ICONS: Record<string, typeof HomeIcon> = {
  '/manage/menu': BowlIcon,
  '/manage/menu-items': BowlIcon,
  '/manage/categories': ClipboardIcon,
  '/manage/addons': CupIcon,
  '/manage/offers': StarIcon,
  '/manage/daily-offers': ClockIcon,
  '/manage/coupons': ReceiptIcon,
  '/manage/loyalty': CoinsIcon,
  '/manage/branches': StoreIcon,
  '/manage/payments': WalletIcon,
  '/manage/staff': UsersIcon,
  '/manage/roles': SlidersIcon,
}

const NAV_ITEMS: { key: SectionKey; icon: typeof HomeIcon }[] = [
  { key: 'home', icon: HomeIcon },
  { key: 'orders', icon: ClipboardIcon },
  { key: 'menu', icon: UtensilsIcon },
  { key: 'reports', icon: ChartIcon },
]

function NavBadge({ count, active, compact }: { count: number; active?: boolean; compact?: boolean }) {
  if (count <= 0) return null
  return (
    <span
      className={`inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
        compact ? 'absolute -top-1 -end-1 h-4 min-w-4 px-1 text-[10px] ring-2 ring-ink-900' : ''
      } ${active ? 'bg-gold-400 text-on-gold' : 'bg-white/15 text-white'}`}
    >
      {count}
    </span>
  )
}

function OpenSwitch({
  t,
  isOpen,
  disabled = false,
  surface = 'dark',
  onToggle,
}: {
  t: T
  isOpen: boolean
  disabled?: boolean
  surface?: 'dark' | 'light'
  onToggle: () => void
}) {
  const closedTrack = surface === 'light' ? 'bg-stone-300' : 'bg-white/25'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOpen}
      aria-label={t.actions.toggleOpen}
      title={t.actions.toggleOpen}
      disabled={disabled}
      onClick={onToggle}
      className="grid h-8 w-12 shrink-0 place-items-center rounded-full p-0.5 disabled:cursor-not-allowed disabled:opacity-55 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
    >
      <span
        aria-hidden="true"
        className={`relative block h-5 w-10 rounded-full transition-colors motion-reduce:transition-none ${
          isOpen ? 'bg-mint-600' : closedTrack
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${
            isOpen ? 'start-5' : 'start-0.5'
          }`}
        />
      </span>
    </button>
  )
}

function SidebarBody({
  t,
  active,
  isOpen,
  showOpenToggle = true,
  canToggleOpen = true,
  togglePending = false,
  brandName,
  brandLogoUrl,
  brandSub,
  orderBadge,
  onToggleOpen,
  onNavigate,
  onClose,
  quickLinks = [],
  quickLinksLabel,
  currentPath = '',
  onNavigatePath,
  collapsed = false,
  onToggleCollapse,
  sections,
}: Props & { onClose?: () => void; collapsed?: boolean; onToggleCollapse?: () => void }) {
  const activeQuickPath = quickLinks.find((link) =>
    [link.path, ...(link.alsoActiveOn ?? [])].some((path) => currentPath === path || currentPath.startsWith(`${path}/`)),
  )?.path
  const settingsActive = active === 'settings' && !activeQuickPath
  const navItems = sections ? NAV_ITEMS.filter((item) => sections.includes(item.key)) : NAV_ITEMS
  const showSettings = !sections || sections.includes('settings')

  const itemClass = (isActive: boolean) =>
    `group relative flex h-10 w-full items-center ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'} rounded-xl text-[13.5px] transition-all motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
      isActive
        ? 'bg-white/[0.14] font-bold text-white shadow-sm ring-1 ring-white/20'
        : 'font-semibold text-white/70 hover:bg-white/[0.07] hover:text-white'
    }`

  const CollapseArrow =
    t.dir === 'rtl'
      ? collapsed
        ? ChevronLeftIcon
        : ChevronRightIcon
      : collapsed
        ? ChevronRightIcon
        : ChevronLeftIcon

  return (
    <>
      <div className={`flex ${collapsed ? 'flex-col-reverse items-center gap-2.5' : 'items-center gap-2.5'} border-b border-white/10 pb-4`}>
        <BrandLogo
          size="md"
          name={brandName}
          logoUrl={brandLogoUrl}
          className="!h-11 !w-11 !rounded-2xl !border-gold-400/40 ring-2 ring-white/10"
        />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold leading-tight text-white" title={brandName}>
              {brandName}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" aria-hidden="true" />
              <p className="truncate text-[11px] font-medium text-white/60" title={brandSub}>
                {brandSub}
              </p>
            </div>
          </div>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? t.actions.menu : t.actions.close}
            aria-expanded={!collapsed}
            title={collapsed ? t.actions.menu : t.actions.close}
            className="hidden h-8 w-8 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 lg:grid"
          >
            <CollapseArrow className="h-4 w-4 shrink-0" />
          </button>
        )}
      </div>

      {!collapsed && <BranchSelector lang={t.dir === 'rtl' ? 'ar' : 'en'} variant="sidebar" />}

      {showOpenToggle &&
        (!collapsed ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2 backdrop-blur-sm">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${isOpen ? 'bg-mint-600 ring-4 ring-mint-600/20' : 'bg-white/40'}`}
                aria-hidden="true"
              />
              <span className="truncate text-xs font-semibold text-white/90">{isOpen ? t.nav.open : t.nav.closed}</span>
            </div>
            <OpenSwitch t={t} isOpen={isOpen} disabled={!canToggleOpen || togglePending} onToggle={onToggleOpen} />
          </div>
        ) : (
          <div className="flex justify-center">
            <OpenSwitch t={t} isOpen={isOpen} disabled={!canToggleOpen || togglePending} onToggle={onToggleOpen} />
          </div>
        ))}

      {navItems.length > 0 && (
      <nav className="flex flex-col gap-1" aria-label={t.nav.label}>
        {!collapsed && (
          <p className="mb-1 px-3 text-[10.5px] font-bold tracking-wider text-white/40">{t.nav.label}</p>
        )}
        {navItems.map(({ key, icon: Icon }) => {
          const isActive = active === key
          const badge = key === 'orders' ? orderBadge : undefined
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onNavigate(key)
                onClose?.()
              }}
              aria-current={isActive ? 'page' : undefined}
              title={t.nav[key]}
              className={itemClass(isActive)}
            >
              {isActive && !collapsed && (
                <span aria-hidden="true" className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-gold-400" />
              )}
              <Icon className={`h-[18px] w-[18px] shrink-0 transition-colors ${isActive ? 'text-gold-300' : 'text-white/65 group-hover:text-white'}`} />
              {!collapsed ? (
                <>
                  <span className="min-w-0 flex-1 truncate text-start">{t.nav[key]}</span>
                  {badge !== undefined && <NavBadge count={badge} active={isActive} />}
                </>
              ) : (
                <>
                  <span className="sr-only">{t.nav[key]}</span>
                  {badge !== undefined && <NavBadge count={badge} active={isActive} compact />}
                </>
              )}
            </button>
          )
        })}
      </nav>
      )}

      {quickLinks.length > 0 && onNavigatePath && (
        <nav className="flex flex-col gap-1 border-t border-white/10 pt-3" aria-label={quickLinksLabel}>
          {!collapsed && (
            <p className="mb-1 px-3 text-[10.5px] font-bold tracking-wider text-white/40">{quickLinksLabel}</p>
          )}
          {quickLinks.map((link) => {
            const Icon = QUICK_LINK_ICONS[link.path] ?? GearIcon
            const isActive = activeQuickPath === link.path
            return (
              <button
                key={link.path}
                type="button"
                onClick={() => {
                  onNavigatePath(link.path)
                  onClose?.()
                }}
                aria-current={isActive ? 'page' : undefined}
                title={link.label}
                className={itemClass(isActive)}
              >
                {isActive && !collapsed && (
                  <span aria-hidden="true" className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-gold-400" />
                )}
                <Icon className={`h-[18px] w-[18px] shrink-0 transition-colors ${isActive ? 'text-gold-300' : 'text-white/65 group-hover:text-white'}`} />
                {!collapsed ? (
                  <span className="min-w-0 flex-1 truncate text-start">{link.label}</span>
                ) : (
                  <span className="sr-only">{link.label}</span>
                )}
              </button>
            )
          })}
        </nav>
      )}

      {showSettings && (
      <div className="mt-auto flex flex-col gap-2 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={() => {
            onNavigate('settings')
            onClose?.()
          }}
          aria-current={settingsActive ? 'page' : undefined}
          title={t.nav.settings}
          className={`relative flex w-full items-center ${collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 p-2.5'} rounded-xl border text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
            settingsActive
              ? 'border-white/25 bg-white/[0.14] text-white shadow-sm'
              : 'border-white/10 bg-black/20 text-white/85 hover:bg-white/[0.1] hover:text-white'
          }`}
        >
          {settingsActive && !collapsed && (
            <span aria-hidden="true" className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-gold-400" />
          )}
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
              settingsActive ? 'bg-gold-400 text-on-gold' : 'bg-white/10 text-gold-300'
            }`}
          >
            <GearIcon className="h-[18px] w-[18px]" />
          </span>
          {!collapsed ? (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold text-white">{t.nav.settings}</span>
              <span className="mt-0.5 block truncate text-[11px] text-white/60">{t.nav.settingsSub}</span>
            </span>
          ) : (
            <span className="sr-only">{t.nav.settings}</span>
          )}
        </button>
      </div>
      )}
    </>
  )
}

export function Sidebar(props: Props) {
  const [collapsed, setCollapsed] = useState(false)
  return (
    <aside
      className={`dashboard-sidebar sticky top-0 hidden h-[100dvh] shrink-0 flex-col gap-4 overflow-y-auto border-e border-white/10 p-4 transition-[width] duration-200 lg:flex ${
        collapsed ? 'w-[76px] px-3' : 'w-[252px]'
      }`}
    >
      <SidebarBody {...props} collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} />
    </aside>
  )
}

export function MobileDrawer({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        tabIndex={-1}
        aria-label={props.t.actions.close}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink-900/50 backdrop-blur-sm"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={props.t.nav.label}
        className="dashboard-sidebar absolute inset-y-0 start-0 flex w-[272px] max-w-[85vw] animate-drawer-in flex-col gap-4 overflow-y-auto rounded-e-2xl border-e border-white/10 p-4 shadow-soft motion-reduce:animate-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={props.t.actions.menu}
          aria-expanded="true"
          title={props.t.actions.menu}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <DotsIcon className="h-5 w-5" />
        </button>
        <SidebarBody {...props} onClose={onClose} />
      </aside>
    </div>
  )
}

export function MobileHeader({
  t,
  brandName,
  brandLogoUrl,
  brandSub,
  isOpen,
  showOpenToggle = true,
  canToggleOpen = true,
  togglePending = false,
  onToggleOpen,
}: Props) {
  return (
    <header className="mb-3 flex min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-white px-3 py-2.5 shadow-card lg:hidden">
      <BrandLogo size="sm" name={brandName} logoUrl={brandLogoUrl} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold leading-tight text-ink-900" title={brandName}>
          {brandName}
        </p>
        <p className="mt-0.5 truncate text-[11px] font-medium text-ink-500" title={brandSub}>
          {brandSub}
        </p>
      </div>
      {showOpenToggle && (
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden text-xs font-semibold text-ink-700 min-[380px]:inline">
            {isOpen ? t.nav.open : t.nav.closed}
          </span>
          <OpenSwitch
            t={t}
            isOpen={isOpen}
            disabled={!canToggleOpen || togglePending}
            surface="light"
            onToggle={onToggleOpen}
          />
        </div>
      )}
    </header>
  )
}
