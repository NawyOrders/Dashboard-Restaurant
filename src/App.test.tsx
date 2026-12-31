import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import { staffLoginResponse, staffRefreshResponse } from './test/fixtures'
import { manageCopy } from './manage/text'

// The signed-out screens read the restaurant's public branding over the same // fetch
vi.mock('./realtime/ordersHub', () => ({
  createOrdersHub: () => ({ on: () => {}, start: async () => {}, stop: async () => {} }),
  createOrderPlacedSource: () => ({ subscribe: () => () => {}, emit: () => {} }),
  useOrdersHub: () => ({ subscribe: () => () => {} }),
}))

vi.mock('./loginBranding', () => ({
  useLoginBranding: () => ({ name: null, logoUrl: null, theme: null }),
  fetchLoginBrand: async () => ({ name: null, logoUrl: null, theme: null }),
}))

const fetchMock = vi.fn<typeof fetch>()
const ar = translations.ar
const en = translations.en

type LoginData = {
  userId: string
  email: string
  fullName: string
  roles: string[]
  permissions: string[]
}

// The dashboard reads /auth/me after every sign-in and reload
let lastLogin: LoginData | null = null

function rememberLogin(body: ReturnType<typeof staffLoginResponse>) {
  lastLogin = { ...body.data, permissions: [...body.data.permissions] }
}

type StoredUser = { id?: string; name?: string; email?: string; roles?: string[]; permissions?: string[] }
type StoredSession = { user?: StoredUser }

function meResponse() {
  let stored: StoredSession | null = null
  try {
    const raw = localStorage.getItem('nawy_dashboard_session')
    stored = raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    stored = null
  }
  const source = lastLogin
  return new Response(JSON.stringify({
    statusCode: 200,
    isSuccess: true,
    errors: null,
    data: {
      user: {
        id: source?.userId ?? stored?.user?.id ?? '00000000-0000-4000-8000-000000000001',
        fullName: source?.fullName ?? stored?.user?.name ?? 'Test operator',
        email: source?.email ?? stored?.user?.email ?? 'staff@example.test',
        roles: source?.roles ?? stored?.user?.roles ?? ['Owner'],
      },
      permissions: source?.permissions ?? stored?.user?.permissions ?? [],
      branchScope: {
        isTenantWide: false,
        branches: [{ id: '00000000-0000-4000-8000-0000000000b1', nameAr: 'فرع الاختبار', nameEn: 'Test Branch' }],
      },
    },
  }))
}

beforeEach(() => {
  lastLogin = null
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input) => {
    if (String(input).includes('/api/v1/auth/me')) return meResponse()
    return new Response(JSON.stringify({}), { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_LOGIN_OWNER_EMAIL', '')
  vi.stubEnv('VITE_LOGIN_MANAGER_EMAIL', '')
  vi.stubEnv('VITE_LOGIN_STAFF_EMAIL', '')
  vi.stubEnv('VITE_LOGIN_PASSWORD', '')
  localStorage.clear()
  sessionStorage.clear()
})

function mount() {
  return render(<StrictMode><App /></StrictMode>)
}

let loginCount = 0
async function signIn(role = 'Owner') {
  loginCount += 1
  const body = staffLoginResponse(role)
  // Unique access token per login so tests don't collide on cached refresh results
  body.data.accessToken = `test-access-token-${loginCount}`
  rememberLogin(body)
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body)))
  fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
  fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test-only' } })
  fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
  await screen.findByRole('button', { name: ar.actions.notifications })
  return body.data.accessToken
}

function triggerLogout() {
  const trigger = screen.getAllByRole('button').find((el) => el.getAttribute('aria-haspopup') === 'menu')
  if (!trigger) throw new Error('User menu trigger not found')
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('menuitem', { name: ar.logout }))
}

describe('authentication lifecycle', () => {
  it('switches direction and language on the login screen', async () => {
    mount()
    expect(document.documentElement).toHaveAttribute('dir', 'rtl')
    await userEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement).toHaveAttribute('dir', 'ltr')
    expect(document.documentElement).toHaveAttribute('lang', 'en')
    expect(screen.getByRole('heading', { name: en.auth.welcome })).toBeVisible()
    expect(document.title).toContain('Nawy Orders')
  })

  it('does not accept forged old localStorage sessions', () => {
    localStorage.setItem('nawy_session', JSON.stringify({ user: { email: 'manager@gmail.com', role: 'owner' }, token: 'fake' }))
    mount()
    expect(screen.getByLabelText(ar.auth.password)).toBeVisible()
    expect(localStorage.getItem('nawy_session')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['Owner', 'BranchManager', 'Staff'])('signs in as %s then out without conditional-hook errors', async (role) => {
    const consoleError = vi.spyOn(console, 'error')
    mount()
    await signIn(role)
    expect(screen.getByText('Test operator')).toBeInTheDocument()
    expect(screen.queryByLabelText(ar.auth.password)).not.toBeInTheDocument()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true })))
    triggerLogout()
    expect(await screen.findByLabelText(ar.auth.password)).toHaveValue('')
    expect(screen.queryByRole('button', { name: ar.actions.notifications })).not.toBeInTheDocument()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('a new tab opens straight into the signed-in session', async () => {
    const view = mount()
    await signIn()
    view.unmount()
    // A new tab starts with an empty sessionStorage but shares localStorage
    sessionStorage.clear()
    mount()
    expect(await screen.findByRole('button', { name: ar.actions.notifications })).toBeInTheDocument()
    expect(screen.queryByLabelText(ar.auth.password)).not.toBeInTheDocument()
  })

  it('adopts a fresher session another tab stored instead of refreshing twice', async () => {
    mount()
    await signIn()
    const key = 'nawy_dashboard_session'
    const stored = JSON.parse(localStorage.getItem(key)!) as { expiresAt: number }
    // A second tab rotates the session first and writes the newer copy.
    const fresher = { ...stored, accessToken: 'rotated-access-token', expiresAt: stored.expiresAt + 1_800_000 }
    localStorage.setItem(key, JSON.stringify(fresher))
    fetchMock.mockClear()
    vi.spyOn(Date, 'now').mockReturnValue(stored.expiresAt + 1_000)
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => {
      expect((JSON.parse(localStorage.getItem(key)!) as { accessToken: string }).accessToken).toBe('rotated-access-token')
    })
    // The HttpOnly refresh cookie was already rotated by the other tab
    expect(fetchMock.mock.calls.find(([target]) => String(target).includes('/api/v2/auth/refresh'))).toBeUndefined()
    expect(screen.getByRole('button', { name: ar.actions.notifications })).toBeInTheDocument()
  })

  it('signs out when expiry is checked on tab focus', async () => {
    mount()
    await signIn()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true })))
    const future = Date.now() + 4_000_000
    vi.spyOn(Date, 'now').mockReturnValue(future)
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(await screen.findByText(ar.auth.sessionExpired)).toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.password)).toBeVisible()
  })

  it('refreshes the session instead of signing out when the token expires', async () => {
    mount()
    await signIn()
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 4_000_000)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(staffRefreshResponse())))
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => {
      // The Home page also loads its orders, so find the refresh call by URL.
      const refreshCall = fetchMock.mock.calls.find(([target]) => String(target).includes('/api/v2/auth/refresh'))
      expect(refreshCall).toBeDefined()
      const [url, init] = refreshCall!
      expect(String(url)).toContain('/api/v2/auth/refresh')
      expect(init?.credentials).toBe('include')
      expect(init?.body).toBeUndefined()
    })
    expect(screen.getByRole('button', { name: ar.actions.notifications })).toBeInTheDocument()
    expect(screen.queryByLabelText(ar.auth.password)).not.toBeInTheDocument()
  })

  it('counts only new orders in the sidebar badge, not every open order', async () => {
    const order = (status: number, suffix: string) => ({
      orderId: `00000000-0000-4000-8000-0000000000${suffix}`,
      orderNumber: `T-${suffix}`,
      status,
      fulfilmentType: 1,
      branchId: 'branch-1',
      customerName: 'Test Customer',
      total: 100,
      vatAmount: null,
      createdAtUtc: new Date().toISOString(),
      paymentMethod: 0,
      paymentStatus: null,
    })
    fetchMock.mockImplementation(async (input) => {
      if (String(input).includes('/api/v1/auth/me')) return meResponse()
      if (String(input).includes('/api/v1/admin/orders')) {
        return new Response(JSON.stringify({
          statusCode: 200,
          isSuccess: true,
          errors: null,
          data: {
            items: [order(0, '01'), order(0, '02'), order(3, '03'), order(6, '04')],
            totalCount: 4,
            page: 1,
            pageSize: 100,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          },
        }))
      }
      return new Response(JSON.stringify({}), { status: 404 })
    })
    mount()
    // The orders entry is only offered to an account that may open orders
    const body = staffLoginResponse('Owner')
    body.data.permissions = [PERMISSIONS.ordersView]
    rememberLogin(body)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body)))
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test-only' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    // Two of the four orders are New (status 0); the badge must show 2, not 3
    expect(await screen.findByRole('button', { name: /الطلبات\s*2/ })).toBeInTheDocument()
  })

  it('keeps the session across a full reload', async () => {
    const first = mount()
    await signIn()
    first.unmount()
    // A reload re-mounts the app from scratch
    mount()
    expect(await screen.findByRole('button', { name: ar.actions.notifications })).toBeInTheDocument()
    expect(screen.queryByLabelText(ar.auth.password)).not.toBeInTheDocument()
  })

  it('keeps the selected branch across a full page reload', async () => {
    const branchAId = '00000000-0000-4000-8000-0000000000b1'
    const branchBId = '00000000-0000-4000-8000-0000000000b2'
    const response = staffLoginResponse('BranchManager') as Record<string, unknown>
    const data = response.data as Record<string, unknown>
    data.permissions = [PERMISSIONS.ordersView]
    data.branchScope = {
      isTenantWide: false,
      branches: [
        { id: branchAId, nameAr: 'فرع أ', nameEn: 'Branch A', isPrimary: true },
        { id: branchBId, nameAr: 'فرع ب', nameEn: 'Branch B', isPrimary: false },
      ],
    }

    const first = mount()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response)))
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test-only' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    const selects = (await screen.findAllByRole('combobox', { name: 'الفرع' })) as HTMLSelectElement[]
    await userEvent.selectOptions(selects[0], branchBId)
    expect(selects[0].value).toBe(branchBId)

    first.unmount()
    mount()
    const reloadedSelects = (await screen.findAllByRole('combobox', { name: 'الفرع' })) as HTMLSelectElement[]
    expect(reloadedSelects.every((el) => el.value === branchBId)).toBe(true)
  })

  it('drops to the login screen after logout, even across a reload', async () => {
    const first = mount()
    await signIn()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true, statusCode: 200, data: null })))
    triggerLogout()
    await screen.findByLabelText(ar.auth.password)
    first.unmount()
    mount()
    expect(await screen.findByLabelText(ar.auth.password)).toBeInTheDocument()
  })

  it('signs out when token refresh fails', async () => {
    mount()
    await signIn()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ errors: { detail: 'RefreshToken.CompromisedReuse' } }), { status: 401 }))
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 4_000_000)
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(await screen.findByText(ar.auth.sessionExpired)).toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.password)).toBeVisible()
  })

  it('clears local UI even when server revocation fails', async () => {
    mount()
    await signIn()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    triggerLogout()
    expect(await screen.findByText(ar.auth.revokeFailed)).toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.password)).toBeVisible()
  })

  it('keeps late revocation warnings visible after a validation attempt', async () => {
    mount()
    await signIn()
    let rejectRevoke!: (reason: Error) => void
    fetchMock.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRevoke = reject }))
    triggerLogout()
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(screen.getByText(ar.auth.emailRequired)).toBeVisible()
    await act(async () => { rejectRevoke(new TypeError('offline')) })
    expect(await screen.findByText(ar.auth.revokeFailed)).toBeVisible()
  })

  it('ignores stale revocation failures after a new successful login', async () => {
    mount()
    await signIn()
    let rejectRevoke!: (reason: Error) => void
    fetchMock.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRevoke = reject }))
    triggerLogout()
    await signIn('Staff')
    await act(async () => { rejectRevoke(new TypeError('offline')) })
    expect(screen.getByRole('button', { name: ar.actions.notifications })).toBeVisible()
    expect(screen.queryByText(ar.auth.revokeFailed)).not.toBeInTheDocument()
  })

  it('works when persistent storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked') })
    mount()
    await signIn()
    expect(screen.getByRole('button', { name: ar.actions.notifications })).toBeVisible()
  })

  it('hides the mode banner, navbar search bar, and status badge, and moves the sidebar menu button into the navbar', async () => {
    mount()
    await signIn()
    expect(screen.queryByText(ar.auth.liveTitle)).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText(ar.searchPlaceholder)).not.toBeInTheDocument()
    expect(screen.queryByText(ar.nav.open)).not.toBeInTheDocument()
    expect(screen.queryByText(ar.nav.closed)).not.toBeInTheDocument()
    const menuButtons = screen.getAllByRole('button', { name: ar.actions.menu })
    expect(menuButtons).toHaveLength(1)
    expect(menuButtons[0].closest('header')).toHaveClass('bg-white/85')
    const header = menuButtons[0].closest('header')!
    const timeEl = header.querySelector('time')
    expect(timeEl).toHaveClass('hidden', 'lg:inline')
  })

  it('resetting authentication resets dashboard UI state cleanly', async () => {
    mount()
    await signIn()
    await userEvent.click(screen.getByRole('button', { name: ar.actions.notifications }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true })))
    triggerLogout()
    await signIn('Staff')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('login form validation and feedback', () => {
  it('focuses invalid fields and makes no empty request', async () => {
    mount()
    await userEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(screen.getByText(ar.auth.emailRequired)).toBeVisible()
    expect(screen.getByText(ar.auth.passwordRequired)).toBeVisible()
    expect(screen.getByLabelText(ar.auth.email)).toHaveFocus()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects malformed email before networking', async () => {
    mount()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'not-an-email' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(await screen.findByText(ar.auth.emailInvalid)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('toggles password visibility with an accessible pressed state', async () => {
    mount()
    await userEvent.click(screen.getByRole('button', { name: ar.auth.show }))
    expect(screen.getByLabelText(ar.auth.password)).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: ar.auth.hide })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: ar.auth.hide }))
    expect(screen.getByLabelText(ar.auth.password)).toHaveAttribute('type', 'password')
  })

  it('shows generic credential failures and focuses the alert', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ errors: { email: 'User does not exist' } }), { status: 401 }))
    mount()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'bad-password' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(await screen.findByRole('alert')).toHaveTextContent(ar.auth.error)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(screen.queryByText('User does not exist')).not.toBeInTheDocument()
  })

  it('disables pending controls and prevents duplicate requests', async () => {
    let resolve!: (response: Response) => void
    fetchMock.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    mount()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test' } })
    const form = screen.getByRole('form')
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(screen.getByLabelText(ar.auth.email)).toBeDisabled()
    expect(screen.getByLabelText(ar.auth.password)).toBeDisabled()
    expect(screen.getByRole('button', { name: ar.auth.submitting })).toBeDisabled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => { resolve(new Response('{}', { status: 401 })) })
    await waitFor(() => expect(screen.getByLabelText(ar.auth.email)).not.toBeDisabled())
  })

  it('aborts the pending request when login unmounts', async () => {
    let signal: AbortSignal | null | undefined
    fetchMock.mockImplementationOnce((_url, init) => {
      signal = init?.signal
      return new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError'))))
    })
    const view = mount()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test' } })
    fireEvent.submit(screen.getByRole('form'))
    view.unmount()
    expect(signal?.aborted).toBe(true)
  })
})

describe('development account defaults', () => {
  beforeEach(() => {
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_LOGIN_OWNER_EMAIL', 'owner@example.test')
    vi.stubEnv('VITE_LOGIN_MANAGER_EMAIL', 'manager@example.test')
    vi.stubEnv('VITE_LOGIN_STAFF_EMAIL', 'staff@example.test')
    vi.stubEnv('VITE_LOGIN_PASSWORD', 'fixture-only')
  })

  it('prefills Owner without signing in or writing credentials to storage', () => {
    const storageWrite = vi.spyOn(Storage.prototype, 'setItem')
    mount()
    expect(screen.getByLabelText(ar.auth.email)).toHaveValue('owner@example.test')
    expect(screen.getByLabelText(ar.auth.password)).toHaveValue('fixture-only')
    expect(screen.getByLabelText(ar.auth.password)).toHaveAttribute('type', 'password')
    for (const role of ['owner', 'manager', 'staff'] as const) {
      expect(screen.queryByRole('button', { name: ar.roles[role] })).not.toBeInTheDocument()
    }
    expect(fetchMock).not.toHaveBeenCalled()
    expect(storageWrite).not.toHaveBeenCalled()
  })

  it.each(['owner', 'manager', 'staff'] as const)('accepts manual %s entry and trusts only server roles', async (role) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(staffLoginResponse('Staff'))))
    mount()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: `${role}@example.test` } })
    expect(fetchMock).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    await screen.findByRole('button', { name: ar.actions.notifications })
    const loginCalls = fetchMock.mock.calls.filter(([target]) => String(target).includes('/auth/login'))
    expect(loginCalls).toHaveLength(1)
    expect(JSON.parse(String(loginCalls[0][1]?.body))).toEqual({ email: `${role}@example.test`, password: 'fixture-only' })
    expect(screen.getByText(ar.roles.staff)).toBeVisible()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true })))
    triggerLogout()
    expect(await screen.findByLabelText(ar.auth.password)).toHaveValue('')
    expect(screen.getByLabelText(ar.auth.email)).toHaveValue('')
  })

  it('does not bypass a failed login with prefilled credentials', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    mount()
    await userEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(await screen.findByRole('alert')).toHaveTextContent(ar.auth.error)
    expect(screen.queryByRole('button', { name: ar.actions.notifications })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'custom@example.test' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.password)).toHaveAttribute('type', 'password')
  })

  it('ignores configured credentials outside development', () => {
    vi.stubEnv('DEV', false)
    mount()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.email)).toHaveValue('')
    expect(screen.getByLabelText(ar.auth.password)).toHaveValue('')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps the form empty when no default accounts are configured', () => {
    vi.stubEnv('VITE_LOGIN_OWNER_EMAIL', '')
    vi.stubEnv('VITE_LOGIN_MANAGER_EMAIL', '')
    vi.stubEnv('VITE_LOGIN_STAFF_EMAIL', '')
    mount()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.password)).toHaveValue('')
  })
})

describe('sidebar management shortcuts', () => {
  async function signInWith(permissions: string[], role = 'Manager') {
    const response = staffLoginResponse(role)
    response.data.permissions = permissions
    rememberLogin(response)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response)))
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test-only' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    await screen.findByRole('button', { name: ar.actions.notifications })
  }

  it('shows all permitted management links directly in the sidebar by priority and hides owner-only staff for managers', async () => {
    mount()
    await signInWith([PERMISSIONS.menuView, PERMISSIONS.menuEdit, PERMISSIONS.offersView, PERMISSIONS.staffView])
    const nav = screen.getAllByRole('navigation', { name: 'الإدارة' })[0]
    // Menu management is the menu page itself, so the management list is offers only
    expect(nav.querySelectorAll('button')).toHaveLength(1)
    expect(nav.textContent).not.toContain(manageCopy.ar.menu.title)
    expect(nav.textContent).toContain(manageCopy.ar.offers.title)
    expect(nav.textContent).not.toContain(manageCopy.ar.staff.title)
  })

  it('offers only the pages the account can open, and hides empty groups', async () => {
    mount()
    await signInWith([PERMISSIONS.ordersView], 'BranchManager')
    const main = screen.getAllByRole('navigation', { name: ar.nav.label })[0]
    const labels = Array.from(main.querySelectorAll('button')).map((b) => b.textContent?.trim())
    expect(labels.some((label) => label?.includes(ar.nav.orders))).toBe(true)
    expect(labels.some((label) => label?.includes(ar.nav.menu))).toBe(false)
    expect(labels.some((label) => label?.includes(ar.nav.reports))).toBe(false)
    // No management entries, so the whole management group goes away
    expect(screen.queryAllByRole('navigation', { name: manageCopy.ar.hubTitle })).toHaveLength(0)
    // Settings needs restaurant settings permission
    expect(screen.queryByRole('button', { name: new RegExp(ar.nav.settings) })).toBeNull()
  })

  it('keeps every entry for an owner', async () => {
    mount()
    await signInWith([
      PERMISSIONS.ordersView, PERMISSIONS.menuView, PERMISSIONS.reportsFinancialView,
      PERMISSIONS.restaurantSettingsView, PERMISSIONS.offersView, PERMISSIONS.branchesView,
      PERMISSIONS.rolesView, PERMISSIONS.staffView, PERMISSIONS.couponsView,
    ], 'Owner')
    const main = screen.getAllByRole('navigation', { name: ar.nav.label })[0]
    const labels = Array.from(main.querySelectorAll('button')).map((b) => b.textContent?.trim())
    for (const key of ['home', 'orders', 'menu', 'reports'] as const) {
      expect(labels.some((label) => label?.includes(ar.nav[key]))).toBe(true)
    }
    expect(screen.getByRole('button', { name: new RegExp(ar.nav.settings) })).toBeInTheDocument()
  })

  it('hides shortcuts the role has no permission for', async () => {
    mount()
    await signInWith([PERMISSIONS.offersView])
    const nav = screen.getAllByRole('navigation', { name: 'الإدارة' })[0]
    expect(nav.querySelectorAll('button')).toHaveLength(1)
  })

  it('shows Coupons and the single Offers entry in the sidebar with offers manage permission', async () => {
    mount()
    await signInWith([PERMISSIONS.offersView, PERMISSIONS.offersManage])
    const nav = screen.getAllByRole('navigation', { name: 'الإدارة' })[0]
    // Offers (with the daily happy hour tab inside) plus coupons; no separate daily offers entry
    expect(nav.querySelectorAll('button')).toHaveLength(2)
    expect(nav.textContent).toContain(manageCopy.ar.coupons.title)
    expect(nav.textContent).toContain(manageCopy.ar.offers.title)
  })

  it('forwards the old daily offers path to the daily tab of the offers page', async () => {
    window.history.pushState({}, '', '/manage/daily-offers')
    mount()
    await signInWith([PERMISSIONS.offersView, PERMISSIONS.offersManage])
    await waitFor(() => expect(window.location.pathname).toBe('/manage/offers'))
    expect(window.location.search).toBe('?tab=daily')
    window.history.pushState({}, '', '/')
  })

  it('shows no management section without any management permission', async () => {
    mount()
    await signInWith(['Orders.Read'])
    expect(screen.queryAllByRole('navigation', { name: 'الإدارة' })).toHaveLength(0)
  })

  it('marks the open management page, not Settings, as current', async () => {
    window.history.pushState({}, '', '/manage/offers')
    mount()
    await signInWith([PERMISSIONS.offersView])
    const nav = screen.getAllByRole('navigation', { name: 'الإدارة' })[0]
    expect(nav.querySelector('button[aria-current="page"]')).not.toBeNull()
    const current = screen.queryAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page').map((b) => b.textContent)
    expect(current).toEqual([expect.stringContaining('العروض')])
    window.history.pushState({}, '', '/')
  })

  it('has no separate menu management entry and forwards its old paths to the menu page', async () => {
    window.history.pushState({}, '', '/manage/categories')
    mount()
    await signInWith([PERMISSIONS.menuView, PERMISSIONS.menuEdit, PERMISSIONS.branchesView])
    const nav = screen.getAllByRole('navigation', { name: 'الإدارة' })[0]
    // The old management paths land on the menu page with their section selected
    await waitFor(() => expect(window.location.pathname).toBe('/menu'))
    expect(window.location.search).toBe('?section=categories')
    expect(nav.textContent).not.toContain(manageCopy.ar.menu.title)
    window.history.pushState({}, '', '/')
  })

  it('removes the management hub button and admin links card from Settings', async () => {
    window.history.pushState({}, '', '/settings')
    mount()
    await signInWith([PERMISSIONS.menuView, PERMISSIONS.branchesView, PERMISSIONS.rolesView])
    await screen.findByRole('heading', { name: ar.settingsPage.title })
    expect(screen.queryByRole('button', { name: manageCopy.ar.hubTitle })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: new RegExp(manageCopy.ar.branches.subtitle) })).not.toBeInTheDocument()
    window.history.pushState({}, '', '/')
  })

  it.each(['/invitation', '/accept-invitation'])(
    'opens the invitation onboarding screen on %s?token=... even when a session is stored',
    async (routePath) => {
      localStorage.setItem(
        'nawy_dashboard_session',
        JSON.stringify({
          apiOrigin: 'https://tenant.test',
          user: { id: '1', name: 'Owner', email: 'owner@test.com', roles: ['Owner'], permissions: [] },
          accessToken: 'tok',
          expiresAt: Date.now() + 60_000,
        }),
      )
      fetchMock.mockImplementation(async (input) => {
        if (String(input).includes('/api/v1/auth/invitations/verify')) {
          return new Response(
            JSON.stringify({
              isSuccess: true,
              statusCode: 200,
              data: {
                fullName: 'Karim Mostafa',
                email: 'karim@burgerhouse.com',
                roleName: 'BranchManager',
                expiresAtUtc: '2026-12-08T20:00:00Z',
              },
            }),
          )
        }
        return new Response(JSON.stringify({}), { status: 404 })
      })
      window.history.pushState({}, '', `${routePath}?token=raw-token-123`)
      mount()
      expect(await screen.findByText('Karim Mostafa')).toBeInTheDocument()
      window.history.pushState({}, '', '/')
    },
  )

  it('shows the open/closed toggle only when a single branch is selected and updates that branch', async () => {
    const branchAId = '00000000-0000-4000-8000-0000000000b1'
    const branchBId = '00000000-0000-4000-8000-0000000000b2'
    const makeBranch = (id: string, nameAr: string, nameEn: string, status: 'Open' | 'TemporarilyClosed', isPrimary: boolean) => ({
      id,
      nameAr,
      nameEn,
      address: 'Address',
      latitude: null,
      longitude: null,
      phone: null,
      status,
      isActive: true,
      isPrimary,
      sortOrder: isPrimary ? 0 : 1,
      workingHours: [],
    })
    let branchList = [
      makeBranch(branchAId, 'فرع أ', 'Branch A', 'Open', true),
      makeBranch(branchBId, 'فرع ب', 'Branch B', 'Open', false),
    ]
    const patchedUrls: string[] = []

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes('/api/v1/admin/branches/') && init?.method === 'PATCH') {
        patchedUrls.push(url)
        const updated = makeBranch(branchBId, 'فرع ب', 'Branch B', 'TemporarilyClosed', false)
        branchList = [branchList[0], updated]
        return new Response(JSON.stringify({ statusCode: 200, isSuccess: true, data: updated, errors: null }), { status: 200 })
      }
      if (url.includes('/api/v1/admin/branches')) {
        return new Response(JSON.stringify({
          statusCode: 200,
          isSuccess: true,
          errors: null,
          data: { items: branchList, totalCount: 2, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
        }), { status: 200 })
      }
      if (url.includes('/api/v1/admin/orders')) {
        return new Response(JSON.stringify({
          statusCode: 200,
          isSuccess: true,
          errors: null,
          data: { items: [], totalCount: 0, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
        }), { status: 200 })
      }
      return new Response(JSON.stringify({}), { status: 404 })
    })

    const response = staffLoginResponse('BranchManager') as Record<string, unknown>
    const data = response.data as Record<string, unknown>
    data.permissions = [PERMISSIONS.ordersView, PERMISSIONS.branchesView, PERMISSIONS.branchesManage]
    data.branchScope = {
      isTenantWide: false,
      branches: [
        { id: branchAId, nameAr: 'فرع أ', nameEn: 'Branch A', isPrimary: true },
        { id: branchBId, nameAr: 'فرع ب', nameEn: 'Branch B', isPrimary: false },
      ],
    }

    mount()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response)))
    fireEvent.change(screen.getByLabelText(ar.auth.email), { target: { value: 'staff@example.test' } })
    fireEvent.change(screen.getByLabelText(ar.auth.password), { target: { value: 'test-only' } })
    fireEvent.click(screen.getByRole('button', { name: ar.auth.submit }))
    await screen.findByRole('button', { name: ar.actions.notifications })

    // Defaults to "All branches" -> open/closed switch must be hidden and both sidebar & navbar branch dropdowns sync
    const selects = (await screen.findAllByRole('combobox', { name: 'الفرع' })) as HTMLSelectElement[]
    expect(selects.length).toBeGreaterThanOrEqual(2)
    expect(selects[0].value).toBe('all')
    expect(selects[1].value).toBe('all')
    expect(selects.some((el) => el.closest('header')?.classList.contains('bg-white/85'))).toBe(true)
    expect(screen.queryByRole('switch', { name: ar.actions.toggleOpen })).not.toBeInTheDocument()

    // Selecting Branch B in one dropdown syncs the other, shows the open/closed switch, and toggles Branch B
    const topbarSelect = selects.find((el) => el.closest('header')?.classList.contains('bg-white/85')) ?? selects[0]
    await userEvent.selectOptions(topbarSelect, branchBId)
    expect(selects.every((el) => el.value === branchBId)).toBe(true)
    const switches = await screen.findAllByRole('switch', { name: ar.actions.toggleOpen })
    expect(switches[0]).toHaveAttribute('aria-checked', 'true')
    await waitFor(() => expect(switches[0]).not.toBeDisabled())

    await userEvent.click(switches[0])
    await waitFor(() => {
      expect(patchedUrls.some((u) => u.endsWith(`/api/v1/admin/branches/${branchBId}`))).toBe(true)
    })
    expect(patchedUrls.some((u) => u.endsWith(`/api/v1/admin/branches/${branchAId}`))).toBe(false)

    // Returning to "All branches" hides the switch again
    await userEvent.selectOptions(topbarSelect, 'all')
    expect(screen.queryByRole('switch', { name: ar.actions.toggleOpen })).not.toBeInTheDocument()
  })

  it('opens the logout option as a dropdown after clicking the user profile trigger', async () => {
    mount()
    await signIn()
    expect(screen.queryByRole('menuitem', { name: ar.logout })).not.toBeInTheDocument()

    const trigger = screen.getAllByRole('button').find((el) => el.getAttribute('aria-haspopup') === 'menu')!
    expect(trigger).toBeDefined()
    await userEvent.click(trigger)

    const logoutItem = screen.getByRole('menuitem', { name: ar.logout })
    expect(logoutItem).toBeVisible()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menuitem', { name: ar.logout })).not.toBeInTheDocument()
  })

  it('places the icon-only sidebar collapse/expand button at the top of the sidebar', async () => {
    mount()
    await signIn()
    const collapseBtn = screen.getByRole('button', { name: ar.actions.close })
    const aside = collapseBtn.closest('aside')!
    expect(aside).toHaveClass('dashboard-sidebar')
    // Must be at the top (inside the first child block), with no text label
    expect(aside.firstElementChild).toContainElement(collapseBtn)
    expect(collapseBtn.textContent).toBe('')
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(collapseBtn)
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'false')
    expect(collapseBtn).toHaveAttribute('aria-label', ar.actions.menu)
    expect(collapseBtn.textContent).toBe('')
  })
})
