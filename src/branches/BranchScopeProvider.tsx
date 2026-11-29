import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AssignedBranch } from '../auth'
import { useAuth } from '../authContext'
import { DEMO_BRANCHES } from './branchScope.demo'

export type BranchSelection = string | 'all'

export type BranchScopeValue = {
  branches: AssignedBranch[]
  isTenantWide: boolean
  isDemo: boolean
  canSelectAll: boolean
  selected: BranchSelection | null
  selectedBranchId: string | null
  selectedBranch: AssignedBranch | null
  setSelected: (next: BranchSelection) => void
}

const BranchScopeContext = createContext<BranchScopeValue | null>(null)

export function BranchScopeProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const branches = auth.isMock ? DEMO_BRANCHES : auth.branchScope.branches
  const isTenantWide = auth.isMock ? true : auth.branchScope.isTenantWide
  const branchIds = branches.map((branch) => branch.id).join(',')

  const defaultSelection = useCallback((): BranchSelection | null => {
    if (isTenantWide && branches.length > 0) return 'all'
    return branches[0]?.id ?? null
  }, [branches, isTenantWide])

  const [selected, setSelectedState] = useState<BranchSelection | null>(defaultSelection)

  // A refreshed context may drop a branch: fall back to a still-valid selection
  useEffect(() => {
    setSelectedState((previous) => {
      if (previous === 'all') return isTenantWide && branches.length > 0 ? previous : defaultSelection()
      if (previous && branches.some((branch) => branch.id === previous)) return previous
      return defaultSelection()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchIds, isTenantWide])

  const setSelected = useCallback(
    (next: BranchSelection) => {
      if (next === 'all') {
        if (isTenantWide && branches.length > 0) setSelectedState('all')
        return
      }
      if (branches.some((branch) => branch.id === next)) setSelectedState(next)
    },
    [branches, isTenantWide],
  )

  const value = useMemo<BranchScopeValue>(() => {
    const selectedBranch = selected && selected !== 'all' ? branches.find((branch) => branch.id === selected) ?? null : null
    return {
      branches,
      isTenantWide,
      isDemo: auth.isMock,
      canSelectAll: isTenantWide && branches.length > 0,
      selected,
      selectedBranchId: selected && selected !== 'all' ? selected : null,
      selectedBranch,
      setSelected,
    }
  }, [branches, isTenantWide, auth.isMock, selected, setSelected])

  return <BranchScopeContext.Provider value={value}>{children}</BranchScopeContext.Provider>
}

export function useBranchScope(): BranchScopeValue {
  const value = useContext(BranchScopeContext)
  if (!value) throw new Error('useBranchScope must be used inside BranchScopeProvider')
  return value
}

// Pages rendered in isolation (unit tests) can opt out of the selector
export function useOptionalBranchScope(): BranchScopeValue | null {
  return useContext(BranchScopeContext)
}