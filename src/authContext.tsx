import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { AssignedBranch, Session } from './auth'
import { can, hasAllPermissions, hasAnyPermission, hasPermission, type PermissionKey } from './authz'

export type AuthContextValue = {
  user: {
    id: string
    fullName: string
    email: string
    roles: string[]
  }
  permissions: string[]
  branchScope: {
    isTenantWide: boolean
    branches: AssignedBranch[]
  }
  isMock: boolean
  hasPermission: (key: PermissionKey) => boolean
  hasAnyPermission: (keys: readonly PermissionKey[]) => boolean
  hasAllPermissions: (keys: readonly PermissionKey[]) => boolean
  canPerformAction: (key: PermissionKey) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

type AuthProviderProps = {
  session: Session
  mock: boolean
  children: ReactNode
}

// Permissions and roles come from the login/refresh payload; /auth/me is not used
export function AuthProvider({ session, mock, children }: AuthProviderProps) {
  const value = useMemo<AuthContextValue>(() => {
    const permissions = session.user.permissions
    return {
      user: {
        id: session.user.id,
        fullName: session.user.name,
        email: session.user.email,
        roles: session.user.roles,
      },
      permissions,
      branchScope: mock
        ? { isTenantWide: true, branches: [] }
        : (session.branchScope ?? { isTenantWide: false, branches: [] }),
      isMock: mock,
      hasPermission: (key: PermissionKey) => hasPermission(permissions, key),
      hasAnyPermission: (keys: readonly PermissionKey[]) => hasAnyPermission(permissions, keys),
      hasAllPermissions: (keys: readonly PermissionKey[]) => hasAllPermissions(permissions, keys),
      canPerformAction: (key: PermissionKey) => can(permissions, key),
    }
  }, [session, mock])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export function usePermission(key: PermissionKey): boolean {
  return useAuth().hasPermission(key)
}