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
  active,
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
    'grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-white text-stone-500 transition-colors hover:border-gold-300 hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:h-11 sm:w-11'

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
    <header className="dashboard-panel p-2.5 sm:p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="order-1 min-w-0 flex-1 lg:w-[250px] lg:flex-none xl:w-[290px]">
          <p className="hidden items-center gap-2 text-[11px] font-bold text-stone-500 sm:flex">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {isOpen && <span className="absolute inline-flex h-full w-full rounded-full bg-mint-600/30" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${isOpen ? 'bg-mint-600' : 'bg-stone-400'}`} />
            </span>
            <span className={isOpen ? 'text-mint-600' : undefined}>{isOpen ? t.nav.open : t.nav.closed}</span>
            <span aria-hidden="true" className="text-line-strong">/</span>
            <time dateTime={toDateKey(selectedDate)} className="hidden truncate font-semibold text-stone-500 sm:inline">
              {dateLabel}
            </time>
          </p>
          {active === 'home' ? (
            <h1 className="mt-0.5 truncate text-lg font-extrabold leading-7 text-stone-800 sm:text-xl">
              {t.auth.welcome}
            </h1>
          ) : (
            <p className="mt-0.5 truncate text-lg font-extrabold leading-7 text-stone-800 sm:text-xl">
              {t.auth.welcome}
            </p>
          )}
        </div>

        <form
          role="search"
          className="order-3 w-full min-w-0 sm:order-2 sm:flex-1"
          onSubmit={(event) => {
            event.preventDefault()
            onSearchSubmit()
          }}
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-stone-500" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              aria-keyshortcuts="/"
              className="h-11 w-full min-w-0 rounded-full border border-line bg-cream-50/80 py-2.5 pe-12 ps-11 text-base text-stone-800 transition-colors placeholder:text-sm placeholder:text-stone-500 hover:border-gold-300 focus:border-gold-300 focus:bg-white [&::-webkit-search-cancel-button]:hidden"
            />
            {!query && (
              <kbd className="pointer-events-none absolute end-3.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-bold text-stone-500 sm:block" title={t.search.shortcut}>
                /
              </kbd>
            )}
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label={t.actions.clearSearch}
                title={t.actions.clearSearch}
                className="absolute end-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-stone-500 hover:bg-cream-100 hover:text-brand-600"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        <div className="order-2 flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={onOpenNotifications} aria-label={t.actions.notifications} title={t.actions.notifications} className={`${iconButton} relative`}>
            <BellIcon className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -end-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            lang={t.dir === 'rtl' ? 'en' : 'ar'}
            dir="auto"
            className="hidden h-10 min-w-11 items-center justify-center rounded-full border border-line bg-white px-3 text-[11px] font-extrabold text-stone-600 transition-colors hover:border-gold-300 hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:inline-flex sm:h-11"
          >
            {t.nav.langToggle}
          </button>
          <span aria-hidden="true" className="hidden h-8 w-px bg-line xl:block" />
          <div className="flex items-center gap-2.5">
            <div className="hidden min-w-0 text-end xl:block">
              <p className="truncate text-sm font-bold leading-tight text-stone-800"><bdi>{user.name}</bdi></p>
              <p className="truncate text-[11px] text-stone-500" title={roleLabel}><bdi>{roleLabel}</bdi></p>
            </div>
            <div
              role="img"
              aria-label={`${user.name} — ${roleLabel}`}
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-sm font-black text-brand-700 ring-2 ring-white sm:h-11 sm:w-11"
            >
              {user.name.trim().charAt(0)}
              <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-white bg-mint-600" />
            </div>
          </div>
          <button type="button" onClick={onLogout} aria-label={t.logout} title={t.logout} className={iconButton}>
            <LogoutIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  )
}
