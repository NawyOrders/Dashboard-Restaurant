import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AuthError,
  fetchCurrentUserContext,
  refreshSession,
  type AuthErrorCode,
  type CurrentUserContext,
  type RefreshResult,
  type Session,
} from './auth'
import { can, hasAllPermissions, hasAnyPermission, hasPermission, type PermissionKey } from './authz'
import type { T } from './i18n'
import { SpinnerIcon } from './icons'

type AuthState =
  | { status: 'loading' }
  | { status: 'ready'; context: CurrentUserContext; isMock: boolean }
  | { status: 'error'; code: AuthErrorCode }

type AuthStore = {
  state: AuthState
  retry: () => void
}

export type AuthContextValue = {
  user: CurrentUserContext['user']
  permissions: string[]
  branchScope: CurrentUserContext['branchScope']
  isMock: boolean
  hasPermission: (key: PermissionKey) => boolean
  hasAnyPermission: (keys: readonly PermissionKey[]) => boolean
  hasAllPermissions: (keys: readonly PermissionKey[]) => boolean
  canPerformAction: (key: PermissionKey) => boolean
}

const AuthStoreContext = createContext<AuthStore | null>(null)

type AuthProviderProps = {
  session: Session
  mock: boolean
  onSessionRefreshed: (next: RefreshResult) => void
  onUnauthorized: () => void
  children: ReactNode
}

function mockContext(session: Session): CurrentUserContext {
  return {
    user: {
      id: session.user.id,
      fullName: session.user.name,
      email: session.user.email,
      roles: session.user.roles,
    },
    permissions: session.user.permissions,
    branchScope: { isTenantWide: true, branches: [] },
  }
}

export function AuthProvider({ session, mock, onSessionRefreshed, onUnauthorized, children }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>(() =>
    mock ? { status: 'ready', context: mockContext(session), isMock: true } : { status: 'loading' },
  )
  const [nonce, setNonce] = useState(0)
  const sessionRef = useRef(session)
  sessionRef.current = session
  const refreshedRef = useRef(onSessionRefreshed)
  refreshedRef.current = onSessionRefreshed
  const unauthorizedRef = useRef(onUnauthorized)
  unauthorizedRef.current = onUnauthorized
  const userId = session.user.id

  useEffect(() => {
    sessionRef.current = session
  })

  useEffect(() => {
    if (mock) {
      setState({ status: 'ready', context: mockContext(sessionRef.current), isMock: true })
      return undefined
    }
    const controller = new AbortController()
    setState({ status: 'loading' })
    const load = async () => {
      let current = sessionRef.current
      let context: CurrentUserContext
      try {
        context = await fetchCurrentUserContext(current, controller.signal)
      } catch (error) {
        if (!(error instanceof AuthError) || error.code !== 'unauthorized') throw error
        // The access token may have expired: rotate once, then retry the context
        let next: RefreshResult
        try {
          next = await refreshSession(current, controller.signal)
        } catch (refreshError) {
          // Only a rejected refresh ends the session; transient failures keep it
          if (
            refreshError instanceof AuthError &&
            (refreshError.code === 'forbidden' || refreshError.code === 'unauthorized')
          ) {
            if (!controller.signal.aborted) unauthorizedRef.current()
            return
          }
          throw refreshError
        }
        if (controller.signal.aborted) return
        refreshedRef.current(next)
        current = { ...current, ...next }
        context = await fetchCurrentUserContext(current, controller.signal)
      }
      if (controller.signal.aborted) return
      setState({ status: 'ready', context, isMock: false })
    }
    load().catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof AuthError && error.code === 'unauthorized') {
        unauthorizedRef.current()
        return
      }
      const code = error instanceof AuthError ? error.code : 'network'
      setState({ status: 'error', code })
    })
    return () => controller.abort()
  }, [mock, userId, nonce])

  const retry = useCallback(() => setNonce((value) => value + 1), [])

  const store = useMemo<AuthStore>(() => ({ state, retry }), [state, retry])

  return <AuthStoreContext.Provider value={store}>{children}</AuthStoreContext.Provider>
}

export function useAuthStatus(): AuthStore {
  const store = useContext(AuthStoreContext)
  if (!store) throw new Error('useAuthStatus must be used inside AuthProvider')
  return store
}

export function useAuth(): AuthContextValue {
  const { state } = useAuthStatus()
  const value = useMemo<AuthContextValue | null>(() => {
    if (state.status !== 'ready') return null
    const { context, isMock } = state
    const permissions = context.permissions
    return {
      user: context.user,
      permissions,
      branchScope: context.branchScope,
      isMock,
      hasPermission: (key: PermissionKey) => hasPermission(permissions, key),
      hasAnyPermission: (keys: readonly PermissionKey[]) => hasAnyPermission(permissions, keys),
      hasAllPermissions: (keys: readonly PermissionKey[]) => hasAllPermissions(permissions, keys),
      canPerformAction: (key: PermissionKey) => can(permissions, key),
    }
  }, [state])
  if (!value) throw new Error('useAuth requires a ready authentication context')
  return value
}

export function usePermission(key: PermissionKey): boolean {
  return useAuth().hasPermission(key)
}

type AuthGateProps = {
  t: T
  onSignOut: () => void
  children: ReactNode
}

export function AuthGate({ t, onSignOut, children }: AuthGateProps) {
  const { state, retry } = useAuthStatus()
  if (state.status === 'ready') return <>{children}</>

  if (state.status === 'loading') {
    return (
      <div className="grid min-h-[60vh] place-items-center bg-cream-50 px-4">
        <div role="status" aria-live="polite" className="dashboard-panel flex items-center gap-3 p-6 text-sm font-semibold text-stone-600">
          <SpinnerIcon className="h-5 w-5 text-brand-600" />
          {t.sessionGate.loading}
        </div>
      </div>
    )
  }

  const forbidden = state.code === 'forbidden'
  return (
    <div className="grid min-h-[60vh] place-items-center bg-cream-50 px-4">
      <section role="alert" className="dashboard-panel max-w-md p-6 text-center">
        <h1 className="text-lg font-extrabold text-stone-800">{t.sessionGate.title}</h1>
        <p className="mt-2 text-sm text-stone-600">{forbidden ? t.sessionGate.forbidden : t.sessionGate.body}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!forbidden && (
            <button type="button" onClick={retry} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
              {t.actions.retry}
            </button>
          )}
          <button type="button" onClick={onSignOut} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-bold text-stone-700 hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
            {t.auth.submit}
          </button>
        </div>
      </section>
    </div>
  )
}