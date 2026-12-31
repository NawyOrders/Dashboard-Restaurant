import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type { Lang } from './i18n'
import { translations } from './i18n'
import { can, PERMISSIONS } from './authz'
import type { Session } from './auth'
import type { BranchDetails } from './api/branches'
import { canOpenModule, canOpenSection, MANAGE_MODULES } from './manage/modules'
import { manageCopy } from './manage/text'
import { API_BASE_URL, clearLegacySession, clearStoredSession, loadStoredSession, refreshSession, revokeSession, saveStoredSession } from './auth'
import { AuthProvider, useAuth } from './authContext'
import { BranchScopeProvider, useBranchScope } from './branches/BranchScopeProvider'
import { listScopedOrdersPage } from './branches/scopedOrders'
import { createApi, isMockErrorRequested, isMockRequested } from './api'
import type { OrdersHubConfig } from './realtime/ordersHub'
import { useOrders } from './useOrders'
import { Login } from './components/Login'
import { AcceptInvitation, INVITATION_PATHS } from './components/AcceptInvitation'
import { SetPassword, SET_PASSWORD_PATH } from './components/SetPassword'
import type { SectionKey } from './types'
import { mapLiveOrder } from './orders'
import { MobileDrawer, MobileHeader, Sidebar } from './components/Sidebar'
import { isMenuSection, type MenuSection } from './pages/MenuPage'
import type { OfferTab } from './pages/OffersPage'
import { Topbar } from './components/Topbar'
import { usePresence, useStatusBranch } from './notifications/usePresence'
import { buildOpenBranchNowPatch, isBranchOpenNow, resolveBranchTimeZone } from './notifications/branchHours'
import { AudioLockBanner, useAudioLocked } from './components/AudioLockBanner'
import { NotificationsDrawer, NotificationsToasts } from './components/NotificationsDrawer'
import { chimeKindFor, playChime, readMuted, unlockAudio, writeMuted } from './notifications/chime'
import { acknowledgeOrder, dismissAlert, enqueueAlert, shouldShowSystemNotification, flashTitle } from './notifications/alerts'
import {
  requestSystemPermission,
  showSystemNotification,
  systemPermission,
  type SystemPermission,
} from './notifications/systemNotifications'
import { useNotifications } from './notifications/useNotifications'
import type { NotificationItem } from './api/notifications'
import { NO_BRAND, useBranding } from './useBranding'
import { useLoginBranding } from './loginBranding'
import { setMediaBase } from './media'
import { BrandContext } from './brandContext'
import { applyTheme, saveThemeCache } from './theme'
import { applyFavicon, faviconHref } from './favicon'
import { CheckIcon, InfoIcon, SpinnerIcon } from './icons'

const HomePage = lazy(() => import('./pages/HomePage'))
const OrdersPage = lazy(() => import('./pages/OrdersPage'))
const MenuPage = lazy(() => import('./pages/MenuPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const OffersPage = lazy(() => import('./pages/OffersPage'))
const LoyaltyPage = lazy(() => import('./pages/LoyaltyPage'))
const CouponsPage = lazy(() => import('./pages/CouponsPage'))
const BranchesPage = lazy(() => import('./pages/BranchesPage'))
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'))
const StaffPage = lazy(() => import('./pages/StaffPage'))
const RolesPage = lazy(() => import('./pages/RolesPage'))

const PATH_BY_SECTION: Record<SectionKey, string> = {
  home: '/',
  orders: '/orders',
  menu: '/menu',
  reports: '/reports',
  settings: '/settings',
}

function sectionFromPath(pathname: string): SectionKey {
  if (pathname.startsWith('/orders')) return 'orders'
  if (pathname.startsWith('/menu')) return 'menu'
  if (pathname.startsWith('/reports')) return 'reports'
  if (pathname.startsWith('/settings') || pathname.startsWith('/manage')) return 'settings'
  return 'home'
}

export default function App() {
  const [lang, setLang] = useState<Lang>('ar')
  const [session, setSession] = useState<Session | null>(() => loadStoredSession())
  const [notice, setNotice] = useState<'sessionExpired' | 'loggedOut' | 'revokeFailed' | null>(null)
  const sessionVersion = useRef(0)
  const sessionRef = useRef(session)
  sessionRef.current = session
  const getAccessToken = useCallback(() => sessionRef.current?.accessToken ?? null, [])
  const t = translations[lang]
  // The signed-out screens show the restaurant's own name and logo.
  const loginBrand = useLoginBranding(lang, !session)
  const loginBrandName = loginBrand.name ?? t.auth.brandTitle

  useEffect(() => { clearLegacySession() }, [])

  // The click that signs in is the gesture browsers want for sound
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Keep the tab's copy of the session in sync so a reload
  useEffect(() => {
    if (session) saveStoredSession(session)
    else clearStoredSession()
  }, [session])

  // Direction applies to the login screen too, before any dashboard mounts
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = t.dir
    if (!session) document.title = `${t.auth.welcome} — ${loginBrandName}`
  }, [lang, t, session, loginBrandName])

  const attemptRefresh = useCallback(async (): Promise<string | null> => {
    const active = sessionRef.current
    if (!active || !API_BASE_URL || active.apiOrigin !== API_BASE_URL) return null
    const version = sessionVersion.current
    // Another tab may already have rotated this session via the shared HttpOnly cookie
    const stored = loadStoredSession()
    if (
      stored &&
      stored.user.id === active.user.id &&
      stored.apiOrigin === active.apiOrigin &&
      stored.expiresAt > active.expiresAt
    ) {
      if (sessionVersion.current === version) {
        const synced: Session = {
          ...active,
          accessToken: stored.accessToken,
          expiresAt: stored.expiresAt,
          ...(stored.branchScope !== undefined ? { branchScope: stored.branchScope } : {}),
        }
        sessionRef.current = synced
        setSession(synced)
        return synced.accessToken
      }
      return null
    }
    try {
      const next = await refreshSession(active)
      if (sessionVersion.current !== version) return null
      const updated: Session = {
        ...active,
        accessToken: next.accessToken,
        expiresAt: next.expiresAt,
        ...(next.branchScope !== undefined ? { branchScope: next.branchScope } : {}),
      }
      sessionRef.current = updated
      saveStoredSession(updated)
      setSession(updated)
      return updated.accessToken
    } catch {
      if (sessionVersion.current === version) {
        sessionVersion.current += 1
        sessionRef.current = null
        setSession(null)
        setNotice('sessionExpired')
      }
      return null
    }
  }, [])

  useEffect(() => {
    if (!session) return
    let timer: ReturnType<typeof setTimeout>
    const version = sessionVersion.current
    const canRefresh = Boolean(API_BASE_URL) && session.apiOrigin === API_BASE_URL
    // Refresh 45s before the 10-minute access token expires, unless the session itself started shorter than 90s.
    const REFRESH_LEAD_MS = 45_000
    const leadMs = canRefresh && session.expiresAt - Date.now() > REFRESH_LEAD_MS * 2 ? REFRESH_LEAD_MS : 0
    const checkExpiry = () => {
      clearTimeout(timer)
      const remaining = session.expiresAt - Date.now()
      if (remaining <= leadMs) {
        if (!canRefresh) {
          if (remaining <= 0 && sessionVersion.current === version) {
            sessionVersion.current += 1
            sessionRef.current = null
            setSession(null)
            setNotice('sessionExpired')
          }
          return
        }
        // Rotate the session via HttpOnly cookie instead of forcing a new login
        void attemptRefresh()
      } else {
        timer = setTimeout(checkExpiry, Math.min(remaining - leadMs, 2_147_483_647))
      }
    }
    checkExpiry()
    window.addEventListener('focus', checkExpiry)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', checkExpiry)
    }
  }, [session, attemptRefresh])

  const handleLogout = () => {
    if (!session) return
    const version = ++sessionVersion.current
    sessionRef.current = null
    setSession(null)
    setNotice('loggedOut')
    void revokeSession(session).then((revoked) => {
      if (!revoked && version === sessionVersion.current) setNotice('revokeFailed')
    })
  }

  const handleSuccess = (next: Session) => {
    sessionVersion.current += 1
    sessionRef.current = next
    setNotice(null)
    setSession(next)
  }

  const mockSession = session
    ? session.apiOrigin.startsWith('mock:') ||
      isMockRequested(typeof window === 'undefined' ? '' : window.location.search)
    : false

  const ownerBranchApi = useMemo(
    () =>
      !mockSession && session
        ? createApi({
            baseUrl: API_BASE_URL,
            getAccessToken,
            onUnauthorized: attemptRefresh,
            mock: false,
          })
        : null,
    [mockSession, session, getAccessToken, attemptRefresh],
  )

  const pathname = typeof window === 'undefined' ? '' : window.location.pathname.replace(/\/+$/, '') || '/'
  const isInvitationRoute = INVITATION_PATHS.includes(pathname)
  const isSetPasswordRoute = pathname === SET_PASSWORD_PATH

  return (
    <BrowserRouter>
      {isInvitationRoute ? (
        <AcceptInvitation
          lang={lang}
          onToggleLang={() => setLang((previous) => previous === 'ar' ? 'en' : 'ar')}
          onDone={() => {
            clearStoredSession()
            setSession(null)
            window.location.assign('/')
          }}
        />
      ) : isSetPasswordRoute && !session ? (
        <SetPassword
          lang={lang}
          onToggleLang={() => setLang((previous) => previous === 'ar' ? 'en' : 'ar')}
          onDone={() => window.location.assign('/')}
        />
      ) : session ? (
        <AuthProvider session={session} mock={mockSession}>
          <BranchScopeProvider api={ownerBranchApi}>
            <Dashboard
              key={`${session.apiOrigin}:${session.user.id}`}
              session={session}
              getAccessToken={getAccessToken}
              onUnauthorized={attemptRefresh}
              lang={lang}
              setLang={setLang}
              onLogout={handleLogout}
            />
          </BranchScopeProvider>
        </AuthProvider>
      ) : (
        <Login t={t} langToggle={t.nav.langToggle} onToggleLang={() => setLang((previous) => previous === 'ar' ? 'en' : 'ar')} onSuccess={handleSuccess} initialNotice={notice ? t.auth[notice] : undefined} brand={loginBrand} />
      )}
    </BrowserRouter>
  )
}

// The authenticated subtree has its own lifecycle
function Dashboard({ session, getAccessToken, onUnauthorized, lang, setLang, onLogout }: {
  session: Session
  getAccessToken: () => string | null
  onUnauthorized: () => Promise<string | null>
  lang: Lang
  setLang: Dispatch<SetStateAction<Lang>>
  onLogout: () => void
}) {
  const t = translations[lang]
  const auth = useAuth()
  const permissions = auth.permissions
  const roles = auth.user.roles
  const branchScope = useBranchScope()
  const selectedBranchId = branchScope.selectedBranchId
  const allowedBranchIds = branchScope.allowedBranchIds
  const allowedBranchKey = allowedBranchIds?.join(',') ?? '*'
  const navigate = useNavigate()
  const location = useLocation()
  const section = sectionFromPath(location.pathname)
  const [branchVersion, setBranchVersion] = useState(0)
  const [branchOverride, setBranchOverride] = useState<BranchDetails | null>(null)
  const [togglingBranch, setTogglingBranch] = useState(false)
  const [toast, setToast] = useState<{ id: number; message: string; kind: 'success' | 'error' } | null>(null)

  const search = typeof window === 'undefined' ? '' : window.location.search
  const mockMode = isMockRequested(search) || session.apiOrigin.startsWith('mock:')
  const api = useMemo(
    () =>
      mockMode
        ? createApi({
            baseUrl: API_BASE_URL,
            getAccessToken: () => session.accessToken,
            mock: true,
            mockError: isMockErrorRequested(search),
          })
        : null,
    [mockMode, search, session],
  )
  // The orders board runs on the real API outside mock mode
  const remoteApi = useMemo(
    () =>
      mockMode
        ? null
        : createApi({
            baseUrl: API_BASE_URL,
            getAccessToken,
            onUnauthorized,
            mock: false,
          }),
    [mockMode, getAccessToken, onUnauthorized],
  )
  // Live order push settings; the connection itself opens only while the // orders board
  const ordersHub = useMemo<OrdersHubConfig | null>(
    () =>
      remoteApi
        ? { baseUrl: API_BASE_URL, getAccessToken: () => session.accessToken }
        : null,
    [remoteApi, session],
  )
  // Sidebar badge: the number of NEW orders waiting for a decision
  const [activeOrders, setActiveOrders] = useState(0)
  const [ordersVersion, setOrdersVersion] = useState(0)
  useEffect(() => {
    if (!remoteApi) {
      setActiveOrders(0)
      return undefined
    }
    const controller = new AbortController()
    const refresh = () => {
      listScopedOrdersPage(remoteApi, { pageNumber: 1, pageSize: 100 }, selectedBranchId, allowedBranchIds, controller.signal)
        .then((page) => {
          if (controller.signal.aborted) return
          setActiveOrders(page.items.map((item) => mapLiveOrder(item, lang)).filter((order) => order.status === 'new').length)
        })
        .catch(() => {
          if (!controller.signal.aborted) setActiveOrders(0)
        })
    }
    refresh()
    const interval = window.setInterval(refresh, 60_000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteApi, lang, section, ordersVersion, selectedBranchId, allowedBranchKey])
  // Preview pages use the local adapter until their endpoints are confirmed
  const featureApi = useMemo(
    () =>
      api ??
      createApi({
        baseUrl: API_BASE_URL,
        getAccessToken: () => session.accessToken,
        mock: true,
        mockError: false,
        mockLatencyMs: 220,
      }),
    [api, session],
  )

  // Home reads the same order list the board uses
  const ordersApi = api ?? remoteApi
  const remote = useOrders(ordersApi, lang, selectedBranchId, ordersVersion, allowedBranchIds)
  const baseRows = ordersApi ? remote.rows : []
  const orders = useMemo(() => baseRows.map((row) => ({ ...row })), [baseRows])
  // Staff notifications: the bell reads the real inbox
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [muted, setMuted] = useState(() => readMuted())
  const [alerts, setAlerts] = useState<NotificationItem[]>([])
  const [systemState, setSystemState] = useState<SystemPermission>(() => systemPermission())
  const notifications = useNotifications({
    api: ordersApi ?? null,
    hub: ordersHub,
    muted,
    // Branch-scoped staff never see another branch's live alert
    allowedBranchIds,
    onAlert: (item) => {
      setAlerts((current) => enqueueAlert(current, item))
      setOrdersVersion((current) => current + 1)
    },
    onResolved: (orderId) => {
      setAlerts((current) => acknowledgeOrder(current, orderId))
      setOrdersVersion((current) => current + 1)
    },
  })
  const unreadCount = notifications.state.unreadCount
  const [titleFlash, setTitleFlash] = useState(false)
  const audioLocked = useAudioLocked()
  const statusBranch = useStatusBranch(ordersApi ?? null, Boolean(ordersApi), selectedBranchId, branchVersion, allowedBranchIds)
  useEffect(() => {
    setBranchOverride(null)
  }, [statusBranch])
  const effectiveBranch =
    branchOverride && statusBranch && branchOverride.id === statusBranch.id
      ? branchOverride
      : statusBranch
  const scopedEffectiveBranch =
    effectiveBranch && (!selectedBranchId || effectiveBranch.id === selectedBranchId)
      ? effectiveBranch
      : null
  const isOpen = isBranchOpenNow(scopedEffectiveBranch, notifications.timeZoneId)
  const presence = usePresence({
    branch: scopedEffectiveBranch,
    timeZoneId: scopedEffectiveBranch ? resolveBranchTimeZone(notifications.timeZoneId) : notifications.timeZoneId,
    socket: notifications.status,
    t,
    lang,
  })
  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current
      writeMuted(next)
      return next
    })
  }, [])
  useEffect(() => {
    // Browsers keep audio locked until the first gesture; the chime needs one
    const unlock = () => {
      unlockAudio()
      void requestSystemPermission().then(setSystemState)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // An unacknowledged alert repeats every 30 seconds until someone acts on it
  useEffect(() => {
    if (!alerts.length || muted) return
    const kind = chimeKindFor(alerts[0].type)
    const timer = window.setInterval(() => playChime(kind), 30_000)
    return () => window.clearInterval(timer)
  }, [alerts, muted])

  const branding = useBranding(remoteApi, lang)
  const brandName = branding.name ?? t.brandName
  const brandLogoUrl = branding.logoUrl
  const brandInfo = useMemo(() => ({ logoUrl: brandLogoUrl, name: brandName }), [brandLogoUrl, brandName])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = t.dir
    // The unread count in the title is what a background tab shows.
    document.title = flashTitle(`${brandName} — ${t.brandSub}`, unreadCount, t.notifications.newOrderTitle, titleFlash)
  }, [lang, t, brandName, unreadCount, titleFlash])

  // A waiting alert in a hidden tab makes the title blink until someone acts
  useEffect(() => {
    if (!alerts.length) {
      setTitleFlash(false)
      return
    }
    const timer = window.setInterval(() => setTitleFlash((on) => (document.visibilityState === 'hidden' ? !on : false)), 1000)
    return () => window.clearInterval(timer)
  }, [alerts.length])

  useEffect(() => {
    // NO_BRAND means branding has not loaded: keep whatever was painted from the cache
    if (branding === NO_BRAND) return
    applyTheme(document.documentElement, branding.theme)
    saveThemeCache(window.localStorage, window.location.host, branding.theme)
  }, [branding])

  useEffect(() => {
    applyFavicon(document, faviconHref(branding.name, branding.logoUrl))
  }, [branding.name, branding.logoUrl])

  // Menu images are object keys; the tenant's own public storage prefix
  useEffect(() => {
    setMediaBase(branding.logoUrl)
  }, [branding.logoUrl])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  // A failed action gets the error colour, so a failure never looks like a success
  const showToast = useCallback(
    (message: string, kind: 'success' | 'error' = 'success') => setToast({ id: Date.now(), message, kind }),
    [],
  )
  const announced = useRef<string | null>(null)
  useEffect(() => {
    const newest = alerts[alerts.length - 1]
    if (!newest || announced.current === newest.eventId) return
    announced.current = newest.eventId
    if (!shouldShowSystemNotification(document.visibilityState ?? 'unknown', document.hasFocus())) return
    showSystemNotification({
      title: `${t.notifications.title} · ${newest.orderNumber}`,
      body: `${newest.customerName} · ${newest.total} ${newest.currency}`,
      tag: newest.eventId,
      iconUrl: brandLogoUrl,
    })
  }, [alerts, t, brandLogoUrl])

  const settleAlert = useCallback(
    (item: NotificationItem, action: 'accept' | 'reject') => {
      if (!ordersApi) return
      const call =
        action === 'accept'
          ? ordersApi.acceptOrder(item.orderId)
          : ordersApi.rejectOrder(item.orderId, t.notifications.rejectReason)
      void call
        .then(() => {
          notifications.markRead(item.notificationId)
          setAlerts((current) => dismissAlert(current, item.notificationId))
          setOrdersVersion((current) => current + 1)
          showToast(`${action === 'accept' ? t.notifications.accept : t.notifications.reject} ✓`)
        })
        .catch(() => showToast(t.notifications.actionFailed))
    },
    [notifications, ordersApi, showToast, t],
  )

  const navigateSection = useCallback((key: SectionKey) => {
    navigate(PATH_BY_SECTION[key])
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [navigate])

  // Only the pages this account can open are offered in the sidebar; the group
  // headers disappear with their last entry.
  const visibleSections = (['home', 'orders', 'menu', 'reports', 'settings'] as const)
    .filter((key) => canOpenSection(key, permissions))

  const quickLinks = MANAGE_MODULES.flatMap((module) =>
    !module.hidden && canOpenModule(module, permissions, roles)
      ? [{ path: module.path, label: module.title(lang) }]
      : [],
  )
  const quickNav = {
    quickLinks,
    quickLinksLabel: manageCopy[lang].hubTitle,
    currentPath: location.pathname,
    onNavigatePath: (path: string) => { navigate(path); window.scrollTo({ top: 0, behavior: 'smooth' }) },
  }

  // The menu page owns its section tabs; the branch picked at the top of it
  // drives per-branch item availability.
  // The offers page groups the general offers and the daily happy hour offers
  const offerTab: OfferTab = new URLSearchParams(location.search).get('tab') === 'daily' ? 'daily' : 'offers'
  const openOfferTab = (next: OfferTab) => {
    navigate(`/manage/offers?tab=${next}`, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const menuSectionParam = new URLSearchParams(location.search).get('section')
  const menuSection: MenuSection = isMenuSection(menuSectionParam) ? menuSectionParam : 'items'
  const openMenuSection = (next: MenuSection) => {
    navigate(`/menu?section=${next}`, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const showOpenToggle = Boolean(selectedBranchId)
  const canToggleOpen = Boolean(showOpenToggle && ordersApi && scopedEffectiveBranch && can(permissions, PERMISSIONS.branchesManage))

  const toggleOpen = async () => {
    if (!ordersApi || !scopedEffectiveBranch || !canToggleOpen || togglingBranch) return
    setTogglingBranch(true)
    const closing = isOpen
    const patch = closing
      ? { status: 'TemporarilyClosed' as const }
      : buildOpenBranchNowPatch(scopedEffectiveBranch, notifications.timeZoneId)
    try {
      const updated = await ordersApi.updateBranch(scopedEffectiveBranch.id, patch)
      setBranchOverride(updated)
      setBranchVersion((v) => v + 1)
      showToast(
        closing
          ? t.actions.branchClosed
          : patch.workingHours
            ? t.actions.branchOpenedHours
            : t.actions.branchOpened,
      )
    } catch {
      showToast(t.actions.branchStatusError)
    } finally {
      setTogglingBranch(false)
    }
  }

  return (
    <BrandContext.Provider value={brandInfo}>
    <div className="dashboard-shell min-h-screen bg-cream-50">
      <AudioLockBanner t={t} visible={audioLocked && !muted} />
      <a href="#dashboard-content" className="sr-only z-[70] rounded-lg bg-white p-3 font-bold text-brand-700 focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        {t.dashboard.skip}
      </a>
      <div className="flex items-start">
        <Sidebar
          t={t}
          active={section}
          sections={visibleSections}
          isOpen={isOpen}
          showOpenToggle={showOpenToggle}
          canToggleOpen={canToggleOpen}
          togglePending={togglingBranch}
          brandName={brandName}
          brandLogoUrl={brandLogoUrl}
          brandSub={t.brandSub}
          orderBadge={activeOrders}
          unreadCount={unreadCount}
          onToggleOpen={() => void toggleOpen()}
          onNavigate={navigateSection}
          {...quickNav}
        />

        <main id="dashboard-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <Topbar
            t={t}
            user={session.user}
            unreadCount={unreadCount}
            selectedDate={new Date()}
            menuOpen={drawerOpen}
            onOpenMenu={() => setDrawerOpen((previous) => !previous)}
            onToggleLang={() => setLang((previous) => previous === 'ar' ? 'en' : 'ar')}
            onLogout={onLogout}
            onOpenNotifications={() => setNotificationsOpen(true)}
          />

          <div className="dashboard-main px-4 pt-4 pb-10 sm:px-6 sm:pt-6 lg:px-8">
            <MobileHeader
              t={t}
              active={section}
              sections={visibleSections}
              isOpen={isOpen}
              showOpenToggle={showOpenToggle}
              canToggleOpen={canToggleOpen}
              togglePending={togglingBranch}
              brandName={brandName}
              brandLogoUrl={brandLogoUrl}
              brandSub={t.brandSub}
              orderBadge={activeOrders}
              unreadCount={unreadCount}
              onToggleOpen={() => void toggleOpen()}
              onNavigate={navigateSection}
              onOpenNotifications={() => setNotificationsOpen(true)}
            />

            <div>
            <Suspense
              fallback={
                <div role="status" aria-live="polite" className="dashboard-panel flex items-center gap-3 p-6 text-sm font-semibold text-ink-500">
                  <SpinnerIcon className="h-5 w-5 text-brand-600" />
                  {t.dashboard.loadingPage}
                </div>
              }
            >
              <Routes>
                <Route
                  path="/"
                  element={
                    <HomePage
                      t={t}
                      lang={lang}
                      orders={orders}
                      api={remoteApi}
                      state={ordersApi ? remote.state : 'ready'}
                      query=""
                      brandName={brandName}
                      isMock={Boolean(api)}
                      refreshKey={ordersVersion}
                      onRetry={remote.reload}
                      onViewAll={() => navigateSection('orders')}
                      onNavigateSection={navigateSection}
                      onToast={showToast}
                    />
                  }
                />
                <Route path="/orders" element={<OrdersPage t={t} lang={lang} presence={presence} api={remoteApi ?? featureApi} ordersHub={ordersHub} permissions={permissions} refreshKey={ordersVersion} onToast={showToast} onOrdersChanged={() => setOrdersVersion((current) => current + 1)} />} />
                <Route
                  path="/menu"
                  element={
                    <MenuPage
                      t={t}
                      lang={lang}
                      api={remoteApi ?? featureApi}
                      permissions={permissions}
                      uploadsEnabled={Boolean(remoteApi)}
                      onToast={showToast}
                      section={menuSection}
                      onSectionChange={openMenuSection}
                    />
                  }
                />
                <Route path="/reports" element={<ReportsPage t={t} lang={lang} api={remoteApi ?? featureApi} onToast={showToast} />} />
                <Route
                  path="/settings"
                  element={
                    <SettingsPage
                      t={t}
                      lang={lang}
                      onToast={showToast}
                      api={ordersApi}
                      branch={scopedEffectiveBranch}
                      isOpen={isOpen}
                      timeZoneId={notifications.timeZoneId}
                      canManageBranch={Boolean(ordersApi && scopedEffectiveBranch && can(permissions, PERMISSIONS.branchesManage))}
                      authSession={{
                        accessToken: session.accessToken,
                        isMock: mockMode,
                      }}
                      onBranchSaved={(updated) => {
                        setBranchOverride(updated)
                        setBranchVersion((v) => v + 1)
                      }}
                    />
                  }
                />
                <Route path="/manage/coupons" element={<CouponsPage t={t} lang={lang} api={remoteApi ?? featureApi} permissions={permissions} onToast={showToast} />} />
                <Route path="/manage/loyalty" element={<LoyaltyPage t={t} lang={lang} api={remoteApi ?? featureApi} roles={roles} uploadsEnabled={Boolean(remoteApi)} onToast={showToast} />} />
                {/* The daily happy hour offers are a tab of the offers page now. */}
                <Route path="/manage/daily-offers" element={<Navigate to="/manage/offers?tab=daily" replace />} />
                <Route
                  path="/manage/offers"
                  element={
                    <OffersPage
                      t={t}
                      lang={lang}
                      api={remoteApi ?? featureApi}
                      permissions={permissions}
                      uploadsEnabled={Boolean(remoteApi)}
                      onToast={showToast}
                      tab={offerTab}
                      onTabChange={openOfferTab}
                    />
                  }
                />
                <Route
                  path="/manage/branches"
                  element={
                    <BranchesPage
                      t={t}
                      lang={lang}
                      api={remoteApi ?? featureApi}
                      permissions={permissions}
                      timeZoneId={notifications.timeZoneId}
                      onChanged={() => {
                        setBranchOverride(null)
                        setBranchVersion((v) => v + 1)
                      }}
                      onToast={showToast}
                    />
                  }
                />
                <Route path="/manage/payments" element={<PaymentsPage t={t} lang={lang} api={remoteApi ?? featureApi} permissions={permissions} onToast={showToast} />} />
                <Route path="/manage/staff" element={<StaffPage t={t} lang={lang} api={remoteApi ?? featureApi} roles={roles} currentUserId={session.user.id} onToast={showToast} />} />
                <Route path="/manage/roles" element={<RolesPage t={t} lang={lang} api={remoteApi ?? featureApi} permissions={permissions} onToast={showToast} />} />
                {/* The menu sections live on the menu page now; the old paths forward there. */}
                <Route path="/manage/menu" element={<Navigate to={`/menu?section=${menuSection}`} replace />} />
                <Route path="/manage/menu-items" element={<Navigate to="/menu?section=items" replace />} />
                <Route path="/manage/categories" element={<Navigate to="/menu?section=categories" replace />} />
                <Route path="/manage/addons" element={<Navigate to="/menu?section=addons" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            </div>
          </div>
        </main>
      </div>

      <MobileDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        t={t}
        sections={visibleSections}
        active={section}
        isOpen={isOpen}
        showOpenToggle={showOpenToggle}
        canToggleOpen={canToggleOpen}
        togglePending={togglingBranch}
        brandName={brandName}
        brandLogoUrl={brandLogoUrl}
        brandSub={t.brandSub}
        orderBadge={activeOrders}
        unreadCount={unreadCount}
        onToggleOpen={() => void toggleOpen()}
        onNavigate={navigateSection}
        {...quickNav}
      />

      <NotificationsDrawer
        t={t}
        lang={lang}
        open={notificationsOpen}
        state={notifications.state}
        status={notifications.status}
        presence={presence}
        loading={notifications.loading}
        muted={muted}
        permissions={permissions}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={notifications.markRead}
        onMarkAllRead={notifications.markAllRead}
        onLoadMore={notifications.loadMore}
        onOpenOrder={(item) => {
          notifications.markRead(item.notificationId)
          setNotificationsOpen(false)
          navigateSection('orders')
        }}
        onToggleMuted={toggleMuted}
        systemPermission={systemState}
      />

      <NotificationsToasts
        t={t}
        lang={lang}
        alerts={alerts}
        permissions={permissions}
        onDismiss={(notificationId) => setAlerts((current) => dismissAlert(current, notificationId))}
        onView={(item) => {
          notifications.markRead(item.notificationId)
          setAlerts((current) => dismissAlert(current, item.notificationId))
          navigateSection('orders')
        }}
        onAccept={(item) => settleAlert(item, 'accept')}
        onReject={(item) => settleAlert(item, 'reject')}
        onOpenAll={() => setNotificationsOpen(true)}
      />

      {toast && (
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
          <div
            key={toast.id}
            className={`flex animate-toast-in items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white shadow-soft ${
              toast.kind === 'error' ? 'bg-error-700' : 'bg-stone-800'
            }`}
          >
            {toast.kind === 'error' ? <InfoIcon className="h-4 w-4 text-error-100" /> : <CheckIcon className="h-4 w-4 text-mint-100" />}
            {toast.message}
          </div>
        </div>
      )}
    </div>
    </BrandContext.Provider>
  )
}
