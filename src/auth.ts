import { extractKnownErrorCodeFromBody } from './errorMessages'

// Contract: /swagger/v1/swagger.json on the configured Nawy Orders tenant API

// One image serves every restaurant
const ADMIN_HOST_SUFFIX = '.admin.nawyorders.com'
const API_HOST_SUFFIX = '.api.nawyorders.com'

export type ApiOriginFailure = 'missingTenant' | 'invalidTenant' | 'invalidOverride'

export type ApiOriginResolution =
  | { ok: true; origin: string }
  | { ok: false; reason: ApiOriginFailure }

function stripPort(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.+$/, '')
}

function normalizeApiOrigin(configured: string): string | null {
  try {
    const url = new URL(configured.trim())
    // Accept only HTTPS origins without embedded credentials.
    if (url.protocol !== 'https:' || url.username || url.password) return null
    url.port = ''
    return url.origin.replace(/\/+$/, '')
  } catch {
    return null
  }
}

function tenantSlugFromHostname(hostname: string): string | null {
  const host = stripPort(hostname)
  if (!host.endsWith(ADMIN_HOST_SUFFIX)) return null
  const slug = host.slice(0, -ADMIN_HOST_SUFFIX.length)
  // Exactly one DNS label: the full tenant slug, including its hash suffix
  if (!slug || slug.includes('.')) return null
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) return null
  return slug
}

// Precedence: explicit VITE_API_BASE_URL override (local dev, Vitest
export function resolveApiOrigin(hostname: string, configured?: string | null): ApiOriginResolution {
  const override = (configured ?? '').trim()
  if (override) {
    const origin = normalizeApiOrigin(override)
    return origin ? { ok: true, origin } : { ok: false, reason: 'invalidOverride' }
  }

  const host = stripPort(hostname)
  if (host.endsWith(ADMIN_HOST_SUFFIX)) {
    const slug = tenantSlugFromHostname(host)
    return slug
      ? { ok: true, origin: `https://${slug}${API_HOST_SUFFIX}` }
      : { ok: false, reason: 'invalidTenant' }
  }

  // admin.nawyorders.com, localhost, 127.0.0.1
  return { ok: false, reason: 'missingTenant' }
}

const configuredApiBaseUrl = typeof import.meta.env.VITE_API_BASE_URL === 'string'
  ? import.meta.env.VITE_API_BASE_URL
  : ''
const apiOriginResolution = resolveApiOrigin(
  typeof window === 'undefined' ? '' : window.location.hostname,
  configuredApiBaseUrl,
)

// Empty when the host cannot identify a tenant and no override is configured
export const API_BASE_URL = apiOriginResolution.ok ? apiOriginResolution.origin : ''
export const API_BASE_URL_ERROR: ApiOriginFailure | null = apiOriginResolution.ok
  ? null
  : apiOriginResolution.reason
export const REQUEST_TIMEOUT_MS = 15_000

export interface AuthUser {
  id: string
  name: string
  email: string
  roles: string[]
  permissions: string[]
}

export interface AssignedBranch {
  id: string
  name?: string
  nameAr?: string
  nameEn?: string
  isPrimary?: boolean
}

export interface BranchScope {
  isTenantWide: boolean
  branches: AssignedBranch[]
}

export interface Session {
  apiOrigin: string
  user: AuthUser
  accessToken: string
  expiresAt: number
  branchScope?: BranchScope
}

export type AuthErrorCode =
  | 'invalidCredentials'
  | 'unauthorized'
  | 'forbidden'
  | 'rateLimited'
  | 'network'
  | 'timeout'
  | 'service'
  | 'invalidResponse'
  | 'configuration'

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    public readonly serverCode: string | null = null,
  ) {
    super(code)
    this.name = 'AuthError'
  }
}

function parseAssignedBranch(value: unknown): AssignedBranch {
  if (!isRecord(value) || !nonEmptyString(value.id)) throw new AuthError('invalidResponse')
  const name = nonEmptyString(value.name) ? value.name : undefined
  const nameAr = nonEmptyString(value.nameAr) ? value.nameAr : undefined
  const nameEn = nonEmptyString(value.nameEn) ? value.nameEn : undefined
  if (!name && !nameAr && !nameEn) throw new AuthError('invalidResponse')
  if (value.isPrimary != null && typeof value.isPrimary !== 'boolean') throw new AuthError('invalidResponse')
  return {
    id: value.id,
    ...(name ? { name } : {}),
    ...(nameAr ? { nameAr } : {}),
    ...(nameEn ? { nameEn } : {}),
    ...(typeof value.isPrimary === 'boolean' ? { isPrimary: value.isPrimary } : {}),
  }
}

function parseBranchScope(value: unknown): BranchScope | undefined {
  if (value == null) return undefined
  if (!isRecord(value) || typeof value.isTenantWide !== 'boolean' || !Array.isArray(value.branches)) {
    throw new AuthError('invalidResponse')
  }
  return {
    isTenantWide: value.isTenantWide,
    branches: value.branches.map(parseAssignedBranch),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function stringArray(value: unknown): string[] {
  if (value == null) return []
  if (!Array.isArray(value) || !value.every(nonEmptyString)) throw new AuthError('invalidResponse')
  return value
}

type AuthEndpoint = '/api/v2/auth/login' | '/api/v2/auth/revoke' | '/api/v2/auth/refresh'

async function request(
  path: AuthEndpoint,
  body?: object,
  signal?: AbortSignal,
  accessToken?: string,
): Promise<{ status: number; ok: boolean; body: unknown; serverCode: string | null }> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) controller.abort()

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      // Send and accept HttpOnly refresh cookies scoped to /api/v2/auth without following redirects.
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    })
    let payload: unknown = null
    let serverCode: string | null = null
    if (response.ok) {
      try {
        payload = await response.json()
      } catch {
        if (controller.signal.aborted) throw new DOMException('Request cancelled', 'AbortError')
        throw new AuthError('invalidResponse')
      }
    } else {
      try {
        serverCode = extractKnownErrorCodeFromBody(await response.json())
      } catch {
        serverCode = null
      }
    }
    return { status: response.status, ok: response.ok, body: payload, serverCode }
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
    if (error instanceof AuthError) throw error
    throw new AuthError(timedOut ? 'timeout' : 'network')
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

function parseAccessTokenFields(data: Record<string, unknown>): {
  accessToken: string
  expiresAt: number
  branchScope?: BranchScope
} {
  const expiresAt = typeof data.expiresAtUtc === 'string' ? Date.parse(data.expiresAtUtc) : NaN
  if (
    !nonEmptyString(data.accessToken) || /[\r\n]/.test(data.accessToken) ||
    typeof data.tokenType !== 'string' || data.tokenType.toLowerCase() !== 'bearer' ||
    !Number.isFinite(expiresAt) || expiresAt <= Date.now() ||
    typeof data.expiresIn !== 'number' || !Number.isFinite(data.expiresIn) || data.expiresIn <= 0
  ) {
    throw new AuthError('invalidResponse')
  }
  const branchScope = parseBranchScope(data.branchScope)
  return {
    accessToken: data.accessToken,
    expiresAt: Math.min(expiresAt, Date.now() + data.expiresIn * 1000),
    ...(branchScope ? { branchScope } : {}),
  }
}

export async function login(email: string, password: string, signal?: AbortSignal): Promise<Session> {
  if (!API_BASE_URL) throw new AuthError('configuration')
  const normalizedEmail = email.trim()
  if (!normalizedEmail || !password) throw new AuthError('invalidCredentials')

  lastRefresh = null
  const response = await request('/api/v2/auth/login', { email: normalizedEmail, password }, signal)
  if ([400, 401, 422].includes(response.status)) throw new AuthError('invalidCredentials', response.serverCode)
  if (response.status === 403) throw new AuthError('forbidden', response.serverCode)
  if (response.status === 429) throw new AuthError('rateLimited', response.serverCode)
  if (!response.ok) throw new AuthError('service')

  const envelope = response.body
  if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
  if (!isRecord(envelope) || envelope.isSuccess !== true || !isRecord(envelope.data)) {
    throw new AuthError('invalidResponse')
  }
  const data = envelope.data
  if (!nonEmptyString(data.userId) || !nonEmptyString(data.email)) {
    throw new AuthError('invalidResponse')
  }
  const token = parseAccessTokenFields(data)

  return {
    apiOrigin: API_BASE_URL,
    user: {
      id: data.userId,
      name: nonEmptyString(data.fullName) ? data.fullName : data.email,
      email: data.email,
      roles: stringArray(data.roles),
      permissions: stringArray(data.permissions),
    },
    ...token,
  }
}

export interface RefreshResult {
  accessToken: string
  expiresAt: number
  branchScope?: BranchScope
}

// The server rotates the HttpOnly refresh cookie on every refresh and revokes the whole family on reuse
let refreshFlight: Promise<RefreshResult> | null = null
// Dedupe back-to-back refreshes initiated for the same access token (e.g. StrictMode / simultaneous 401s)
let lastRefresh: { fromAccessToken: string; at: number; result: RefreshResult } | null = null

export function refreshSession(session: Session, signal?: AbortSignal): Promise<RefreshResult> {
  if (!API_BASE_URL || session.apiOrigin !== API_BASE_URL) {
    return Promise.reject(new AuthError('configuration'))
  }
  if (lastRefresh && lastRefresh.fromAccessToken === session.accessToken && Date.now() - lastRefresh.at < 60_000) {
    return Promise.resolve(lastRefresh.result)
  }
  if (!refreshFlight) {
    const fromAccessToken = session.accessToken
    refreshFlight = request('/api/v2/auth/refresh', undefined, signal)
      .then(parseRefresh)
      .then((result) => {
        lastRefresh = { fromAccessToken, at: Date.now(), result }
        return result
      })
      .catch((error) => {
        lastRefresh = null
        throw error
      })
      .finally(() => { refreshFlight = null })
  }
  return refreshFlight
}

function parseRefresh(response: { status: number; ok: boolean; body: unknown; serverCode?: string | null }): RefreshResult {
  if (response.status === 401) throw new AuthError('unauthorized', response.serverCode ?? null)
  if (response.status === 403) throw new AuthError('forbidden', response.serverCode ?? null)
  if (response.status === 429) throw new AuthError('rateLimited', response.serverCode ?? null)
  if (!response.ok) throw new AuthError('service')
  const envelope = response.body
  if (!isRecord(envelope) || envelope.isSuccess !== true || !isRecord(envelope.data)) {
    throw new AuthError('invalidResponse')
  }
  return parseAccessTokenFields(envelope.data)
}

// Sign-out always clears the local session in App, even if revocation is offline
export async function revokeSession(session: Session): Promise<boolean> {
  lastRefresh = null
  if (session.apiOrigin !== API_BASE_URL) return false
  try {
    const response = await request(
      '/api/v2/auth/revoke',
      { reason: 'User signed out of restaurant dashboard' },
      undefined,
      session.accessToken,
    )
    if (response.status === 409) return true
    return response.ok && isRecord(response.body) && response.body.isSuccess === true
  } catch {
    return false
  }
}

const LEGACY_SESSION_KEYS = ['nawy_session', 'refreshToken'] as const

// Delete obsolete v1 / demo storage keys
export function clearLegacySession(): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    const store = browserStorage(name)
    if (!store) continue
    for (const key of LEGACY_SESSION_KEYS) {
      try {
        store.removeItem(key)
      } catch {
        // Authentication remains functional when browser storage is disabled.
      }
    }
  }
}

// Persisted session storage (user metadata + access token only; refresh token is HttpOnly cookie)
const SESSION_STORAGE_KEY = 'nawy_dashboard_session'

function browserStorage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window[name]
  } catch {
    // Some browsers throw on access when storage is blocked.
    return null
  }
}

function sanitizeSession(session: Session): Session {
  return {
    apiOrigin: session.apiOrigin,
    user: session.user,
    accessToken: session.accessToken,
    expiresAt: session.expiresAt,
    ...(session.branchScope !== undefined ? { branchScope: session.branchScope } : {}),
  }
}

function isStoredSession(value: unknown): value is Session {
  if (!isRecord(value) || !isRecord(value.user)) return false
  if (value.branchScope !== undefined) {
    if (
      !isRecord(value.branchScope) ||
      typeof value.branchScope.isTenantWide !== 'boolean' ||
      !Array.isArray(value.branchScope.branches)
    ) {
      return false
    }
  }
  return (
    nonEmptyString(value.apiOrigin) &&
    nonEmptyString(value.accessToken) &&
    typeof value.expiresAt === 'number' &&
    nonEmptyString(value.user.id) &&
    nonEmptyString(value.user.email) &&
    Array.isArray(value.user.roles) &&
    Array.isArray(value.user.permissions)
  )
}

function readStored(store: Storage | null): Session | null {
  if (!store) return null
  try {
    const raw = store.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    // A session minted for another API origin (tenant host) is not ours.
    if (!isStoredSession(parsed) || parsed.apiOrigin !== API_BASE_URL) return null
    const clean = sanitizeSession(parsed)
    // Strip any legacy refreshToken field left by v1 clients.
    if (isRecord(parsed) && 'refreshToken' in parsed) {
      try {
        store.setItem(SESSION_STORAGE_KEY, JSON.stringify(clean))
      } catch {
        // Best-effort cleanup only.
      }
    }
    return clean
  } catch {
    return null
  }
}

export function loadStoredSession(): Session | null {
  const stored = readStored(browserStorage('localStorage'))
  if (stored) return stored
  // An older build kept the session in sessionStorage
  const legacy = readStored(browserStorage('sessionStorage'))
  if (legacy) {
    saveStoredSession(legacy)
    try {
      browserStorage('sessionStorage')?.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Nothing to clean up when storage is disabled.
    }
  }
  return legacy
}

export function saveStoredSession(session: Session): void {
  try {
    const store = browserStorage('localStorage')
    const clean = sanitizeSession(session)
    const existing = readStored(store)
    // Another tab may already hold a fresher copy of this session
    if (existing && existing.user.id === clean.user.id && existing.expiresAt > clean.expiresAt) return
    store?.setItem(SESSION_STORAGE_KEY, JSON.stringify(clean))
  } catch {
    // Storage disabled: the tab keeps working until it reloads.
  }
}

export function clearStoredSession(): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      browserStorage(name)?.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Storage disabled: nothing to clear.
    }
  }
}
