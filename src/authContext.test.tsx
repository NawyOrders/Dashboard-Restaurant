import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { API_BASE_URL, type Session } from './auth'
import { AuthProvider, useAuth, usePermission } from './authContext'
import { PERMISSIONS } from './authz'

function session(): Session {
  return {
    apiOrigin: API_BASE_URL,
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Owner',
      email: 'owner@example.test',
      roles: ['Owner'],
      permissions: [PERMISSIONS.ordersView, PERMISSIONS.menuView],
    },
    accessToken: 'test-access-token',
    refreshToken: 'test-refresh-token',
    expiresAt: Date.now() + 3_600_000,
  }
}

function Probe() {
  const auth = useAuth()
  return (
    <p>
      {auth.permissions.join(',')}|{auth.user.roles.join(',')}|{String(auth.isMock)}|{String(auth.branchScope.isTenantWide)}|
      {auth.branchScope.branches.length}|{String(auth.hasPermission(PERMISSIONS.menuView))}
    </p>
  )
}

function MenuProbe() {
  return <p>{String(usePermission(PERMISSIONS.menuEdit))}</p>
}

describe('AuthProvider', () => {
  it('exposes the permissions and roles issued at sign-in', () => {
    render(
      <AuthProvider session={session()} mock={false}>
        <Probe />
        <MenuProbe />
      </AuthProvider>,
    )
    expect(screen.getByText('orders.view,menu.view|Owner|false|false|0|true')).toBeInTheDocument()
    expect(screen.getByText('false')).toBeInTheDocument()
  })

  it('marks mock sessions and keeps branch data out of live mode', () => {
    render(
      <AuthProvider session={session()} mock>
        <Probe />
      </AuthProvider>,
    )
    expect(screen.getByText('orders.view,menu.view|Owner|true|true|0|true')).toBeInTheDocument()
  })

  it('exposes branchScope from the live session when present', () => {
    const scoped: Session = {
      ...session(),
      branchScope: {
        isTenantWide: false,
        branches: [{ id: '0195-b1', name: 'Nasr City', isPrimary: true }],
      },
    }
    render(
      <AuthProvider session={scoped} mock={false}>
        <Probe />
      </AuthProvider>,
    )
    expect(screen.getByText('orders.view,menu.view|Owner|false|false|1|true')).toBeInTheDocument()
  })

  it('rejects use outside the provider', () => {
    expect(() => render(<Probe />)).toThrow('useAuth must be used inside AuthProvider')
  })
})