import { useEffect, useRef } from 'react'
import type { T } from '../i18n'
import type { AuthUser } from '../auth'
import type { SectionKey } from '../types'
import { formatFullDate, toDateKey } from '../calendar'
import { numberLocale } from '../orders'
import { BellIcon, CloseIcon, LogoutIcon, SearchIcon } from '../icons'

type Props = {
  t: T
  user: AuthUser
  active: SectionKey
  isOpen: boolean
  query: string
  unreadCount: number
  selectedDate: Date
  onQueryChange: (query: string) => void
  onSearchSubmit: () => void
  onToggleLang: () => void
  onLogout: () => void
  onOpenNotifications: () => void
}

export function Topbar({
  t,
  user,
  isOpen,
  query,
  unreadCount,
  selectedDate,
  onQueryChange,
  onSearchSubmit,
  onToggleLang,
  onLogout,
  onOpenNotifications,
}: Props) {
  const searchRef = useRef<HTMLInputElement>(null)
  const dateLabel = formatFullDate(selectedDate, numberLocale(t.dir === 'rtl' ? 'ar' : 'en'))
  const roleLabels: Record<string, string> = { Owner: t.roles.owner, BranchManager: t.roles.manager, Staff: t.roles.staff }
  const roleLabel = user.roles.map((role) => roleLabels[role] ?? role).join(', ') || t.auth.staffOnly
  const iconButton =
    'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink-500 transition-colors hover:border-line-strong hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-white/85 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <div className="order-1 flex min-w-0 items-center gap-2.5">
          <span className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold ${isOpen ? 'border-mint-600/20 bg-mint-100/50 text-[#176B4B]' : 'border-line bg-cream-50 text-ink-500'}`}>
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {isOpen && <span className="absolute inline-flex h-full w-full rounded-full bg-mint-600/35" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${isOpen ? 'bg-mint-600' : 'bg-stone-400'}`} />
            </span>
            <span>{isOpen ? t.nav.open : t.nav.closed}</span>
          </span>
          <time dateTime={toDateKey(selectedDate)} className="hidden truncate text-xs font-medium text-ink-500 sm:inline">
            {dateLabel}
          </time>
        </div>

        <form
          role="search"
          className="order-3 w-full min-w-0 sm:order-2 sm:max-w-xs sm:flex-1 lg:max-w-md"
          onSubmit={(event) => {
            event.preventDefault()
            onSearchSubmit()
          }}
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              aria-keyshortcuts="/"
              className="!min-h-9 h-9 w-full min-w-0 rounded-full border border-line bg-cream-50/80 py-1.5 pe-10 ps-9 text-[13px] text-ink-900 transition-colors placeholder:text-xs placeholder:text-ink-500 hover:border-line-strong focus:border-brand-400 focus:bg-white [&::-webkit-search-cancel-button]:hidden"
            />
            {!query && (
              <kbd
                className="pointer-events-none absolute end-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-500 sm:block"
                title={t.search.shortcut}
              >
                /
              </kbd>
            )}
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label={t.actions.clearSearch}
                title={t.actions.clearSearch}
                className="absolute end-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-ink-500 hover:bg-cream-100 hover:text-brand-600"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </form>

        <div className="order-2 flex shrink-0 items-center gap-2 sm:order-3">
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
          <div className="flex items-center gap-2">
            <div className="hidden min-w-0 text-end xl:block">
              <p className="truncate text-[13px] font-bold leading-tight text-ink-900">
                <bdi>{user.name}</bdi>
              </p>
              <p className="truncate text-[11px] font-medium text-ink-500" title={roleLabel}>
                <bdi>{roleLabel}</bdi>
              </p>
            </div>
            <div
              role="img"
              aria-label={`${user.name} — ${roleLabel}`}
              className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-700 text-xs font-bold text-white shadow-sm ring-2 ring-gold-400/35"
            >
              {user.name.trim().charAt(0)}
              <span className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-mint-600" />
            </div>
          </div>
          <button type="button" onClick={onLogout} aria-label={t.logout} title={t.logout} className={iconButton}>
            <LogoutIcon className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </header>
  )
}
