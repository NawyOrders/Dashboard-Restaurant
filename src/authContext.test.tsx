import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  API_BASE_URL,
  AuthError,
  fetchCurrentUserContext,
  type Session,
} from './auth'
import { AuthGate, AuthProvider, useAuth } from './authContext'
import { translations } from './i18n'

const t = translations.en
const fetchMock = vi.fn<typeof fetch>()

function session(): Session {
  return {
    apiOrigin: API_BASE_URL,
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Owner',
      email: 'owner@example.test',
      roles: ['Owner'],
      permissions: ['orders.view'],
    },
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    expiresAt: Date.now() + 3_600_000,
  }
}

function contextBody() {
  return {
    statusCode: 200,
    isSuccess: true,
    errors: null,
    data: {
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        fullName: 'Owner',
        email: 'owner@example.test',
        roles: ['Owner'],
      },
      permissions: ['orders.view', 'menu.view'],
      branchScope: {
        isTenantWide: false,
        branches: [{ id: '00000000-0000-4000-8000-0000000000b1', nameAr: 'فرع', nameEn: 'Branch' }],
      },
    },
  }
}

function refreshBody() {
  return {
    statusCode: 200,
    isSuccess: true,
    errors: null,
    data: {
      accessToken: 'rotated-access-token',
      tokenType: 'Bearer',
      expiresIn: 3600,
      expiresAtUtc: new Date(Date.now() + 3_600_000).toISOString(),
      refreshToken: 'rotated-refresh-token',
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('fetchCurrentUserContext', () => {
  it('parses the user, permissions and branch scope from /auth/me', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(contextBody())))

    const context = await fetchCurrentUserContext(session())
    expect(context.user.id).toBe('00000000-0000-4000-8000-000000000001')
    expect(context.permissions).toEqual(['orders.view', 'menu.view'])
    expect(context.branchScope.isTenantWide).toBe(false)
    expect(context.branchScope.branches).toEqual([
      { id: '00000000-0000-4000-8000-0000000000b1', nameAr: 'فرع', nameEn: 'Branch' },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/auth/me')
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer test-access-token')
  })

  it('rejects a malformed context instead of guessing permissions', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ isSuccess: true, data: { user: { email: 'x@y.test' }, permissions: [] } })),
    )
    await expect(fetchCurrentUserContext(session())).rejects.toMatchObject({ code: 'invalidResponse' })
  })

  it('maps a 401 to the unauthorized code', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    const pending = fetchCurrentUserContext(session())
    await expect(pending).rejects.toBeInstanceOf(AuthError)
    await expect(pending).rejects.toMatchObject({ code: 'unauthorized' })
  })
})

function Probe() {
  const auth = useAuth()
  return <p>{auth.permissions.join(',')}</p>
}

function renderProvider(hooks: { onSessionRefreshed?: () => void; onUnauthorized?: () => void } = {}) {
  return render(
    <AuthProvider
      session={session()}
      mock={false}
      onSessionRefreshed={hooks.onSessionRefreshed ?? (() => {})}
      onUnauthorized={hooks.onUnauthorized ?? (() => {})}
    >
      <AuthGate t={t} onSignOut={() => {}}>
        <Probe />
      </AuthGate>
    </AuthProvider>,
  )
}

describe('AuthProvider lifecycle', () => {
  it('renders the dashboard only after the context loads', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(contextBody())))
    renderProvider()
    expect(screen.getByRole('status')).toHaveTextContent(t.sessionGate.loading)
    expect(await screen.findByText('orders.view,menu.view')).toBeInTheDocument()
  })

  it('shows a retry state on network failure and recovers', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    renderProvider()
    expect(await screen.findByText(t.sessionGate.title)).toBeInTheDocument()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(contextBody())))
    await userEvent.click(screen.getByRole('button', { name: t.actions.retry }))
    expect(await screen.findByText('orders.view,menu.view')).toBeInTheDocument()
  })

  it('rotates the token once on 401 and keeps the session', async () => {
    vi.stubGlobal('fetch', fetchMock)
    const refreshed = vi.fn()
    fetchMock.mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/api/v1/auth/me')) {
        const calls = fetchMock.mock.calls.filter(([target]) => String(target).includes('/auth/me')).length
        return calls === 1
          ? new Response('{}', { status: 401 })
          : new Response(JSON.stringify(contextBody()))
      }
      if (url.includes('/api/v1/auth/refresh')) return new Response(JSON.stringify(refreshBody()))
      return new Response('{}', { status: 404 })
    })
    renderProvider({ onSessionRefreshed: refreshed })
    expect(await screen.findByText('orders.view,menu.view')).toBeInTheDocument()
    expect(refreshed).toHaveBeenCalledTimes(1)
  })

  it('ends the session when the refresh is rejected', async () => {
    vi.stubGlobal('fetch', fetchMock)
    const unauthorized = vi.fn()
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/api/v1/auth/refresh')
        ? new Response('{}', { status: 401 })
        : new Response('{}', { status: 401 }),
    )
    renderProvider({ onUnauthorized: unauthorized })
    await waitFor(() => expect(unauthorized).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('orders.view,menu.view')).not.toBeInTheDocument()
  })
})