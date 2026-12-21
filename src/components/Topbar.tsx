import { useEffect, useRef, useState } from 'react'
import type { T } from '../i18n'
import type { AuthUser } from '../auth'
import { formatFullDate, toDateKey } from '../calendar'
import { numberLocale } from '../orders'
import { BellIcon, ChevronDownIcon, DotsIcon, LogoutIcon } from '../icons'
import { BranchSelector } from '../branches/BranchSelector'

type Props = {
  t: T
  user: AuthUser
  unreadCount: number
  selectedDate: Date
  menuOpen?: boolean
  onOpenMenu?: () => void
  onToggleLang: () => void
  onLogout: () => void
  onOpenNotifications: () => void
}

export function Topbar({
  t,
  user,
  unreadCount,
  selectedDate,
  menuOpen = false,
  onOpenMenu,
  onToggleLang,
  onLogout,
  onOpenNotifications,
}: Props) {
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const dateLabel = formatFullDate(selectedDate, numberLocale(t.dir === 'rtl' ? 'ar' : 'en'))
  const roleLabels: Record<string, string> = { Owner: t.roles.owner, BranchManager: t.roles.manager, Staff: t.roles.staff }
  const roleLabel = user.roles.map((role) => roleLabels[role] ?? role).join(', ') || t.auth.staffOnly
  const iconButton =
    'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink-500 transition-colors hover:border-line-strong hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'

  useEffect(() => {
    if (!userMenuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [userMenuOpen])

  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-white/85 px-3 py-2.5 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          {onOpenMenu && (
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label={t.actions.menu}
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              title={t.actions.menu}
              className={`${iconButton} lg:hidden`}
            >
              <DotsIcon className="h-5 w-5" />
            </button>
          )}
          <BranchSelector lang={t.dir === 'rtl' ? 'ar' : 'en'} variant="topbar" className="min-w-0 flex-1 sm:flex-initial lg:hidden" />
          <time dateTime={toDateKey(selectedDate)} className="hidden truncate text-xs font-medium text-ink-500 lg:inline">
            {dateLabel}
          </time>
        </div>

        <div className="hidden lg:flex lg:justify-center">
          <BranchSelector lang={t.dir === 'rtl' ? 'ar' : 'en'} variant="topbar" />
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2 lg:flex-1">
          <button
            type="button"
            onClick={onToggleLang}
            lang={t.dir === 'rtl' ? 'en' : 'ar'}
            dir="auto"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-line bg-white px-3 text-xs font-bold text-ink-700 transition-colors hover:border-line-strong hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            {t.nav.langToggle}
          </button>
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={t.actions.notifications}
            title={t.actions.notifications}
            className={`${iconButton} relative`}
          >
            <BellIcon className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <span aria-hidden="true" className="hidden h-6 w-px bg-line xl:block" />
          <div ref={userMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              aria-label={`${user.name} — ${roleLabel}`}
              className={`flex items-center gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                userMenuOpen ? 'bg-cream-100' : ''
              }`}
            >
              <div className="hidden min-w-0 text-end xl:block">
                <p className="truncate text-[13px] font-bold leading-tight text-ink-900">
                  <bdi>{user.name}</bdi>
                </p>
                <p className="truncate text-[11px] font-medium text-ink-500" title={roleLabel}>
                  <bdi>{roleLabel}</bdi>
                </p>
              </div>
              <div
                aria-hidden="true"
                className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-700 text-xs font-bold text-white shadow-sm ring-2 ring-gold-400/35"
              >
                {user.name.trim().charAt(0)}
                <span className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-mint-600" />
              </div>
              <ChevronDownIcon
                className={`h-3.5 w-3.5 shrink-0 text-ink-500 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                aria-label={user.name}
                className="absolute end-0 top-full z-40 mt-2 w-56 origin-top-end rounded-2xl border border-line bg-white p-1.5 text-ink-900 shadow-soft"
              >
                <div className="border-b border-line/70 px-3 py-2">
                  <p className="truncate text-xs font-bold text-ink-900">
                    <bdi>{user.name}</bdi>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-ink-500">
                    <bdi>{roleLabel}</bdi>
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    onLogout()
                  }}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs font-bold text-error-700 transition-colors hover:bg-error-50 focus:bg-error-50 focus:outline-none"
                >
                  <LogoutIcon className="h-4 w-4 shrink-0 text-error-600" />
                  <span>{t.logout}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
