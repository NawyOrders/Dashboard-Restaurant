import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Api } from '../api/Api'
import type { AssignedBranch } from '../auth'
import { useAuth } from '../authContext'
import { DEMO_BRANCHES } from './branchScope.demo'

export type BranchSelection = string | 'all'

export type BranchScopeValue = {
  branches: AssignedBranch[]
  isTenantWide: boolean
  isDemo: boolean
  canSelectAll: boolean
  allowedBranchIds: string[] | null
  selected: BranchSelection | null
  selectedBranchId: string | null
  selectedBranch: AssignedBranch | null
  setSelected: (next: BranchSelection) => void
}

const BranchScopeContext = createContext<BranchScopeValue | null>(null)

export function BranchScopeProvider({ children, api = null }: { children: ReactNode; api?: Api | null }) {
  const auth = useAuth()
  const isTenantWide = auth.isMock ? true : auth.branchScope.isTenantWide
  const [ownerBranches, setOwnerBranches] = useState<AssignedBranch[]>([])

  // Owner login returns branchScope { isTenantWide: true, branches: [] }; fetch tenant branches so Owner can filter by branch.
  const needsOwnerBranches = isTenantWide && !auth.isMock && auth.branchScope.branches.length === 0 && Boolean(api)
  useEffect(() => {
    if (!needsOwnerBranches || !api) {
      setOwnerBranches([])
      return undefined
    }
    const controller = new AbortController()
    api
      .listBranches({ pageSize: 100 }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        const active = page.items
          .filter((branch) => branch.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder)
        const source = active.length > 0 ? active : page.items
        setOwnerBranches(
          source.map((branch) => ({
            id: branch.id,
            nameAr: branch.nameAr,
            nameEn: branch.nameEn,
            isPrimary: branch.isPrimary,
          })),
        )
      })
      .catch(() => {
        if (!controller.signal.aborted) setOwnerBranches([])
      })
    return () => controller.abort()
  }, [api, needsOwnerBranches])

  const branches = auth.isMock
    ? DEMO_BRANCHES
    : auth.branchScope.branches.length > 0
      ? auth.branchScope.branches
      : ownerBranches
  const branchIds = branches.map((branch) => branch.id).join(',')
  const canSelectAll = branches.length > 1 || (isTenantWide && branches.length > 0)

  const defaultSelection = useCallback((): BranchSelection | null => {
    if (canSelectAll) return 'all'
    return (branches.find((branch) => branch.isPrimary) ?? branches[0])?.id ?? null
  }, [branches, canSelectAll])

  const [selected, setSelectedState] = useState<BranchSelection | null>(defaultSelection)

  // A refreshed context may drop a branch: fall back to a still-valid selection
  useEffect(() => {
    setSelectedState((previous) => {
      if (previous === 'all') return canSelectAll ? previous : defaultSelection()
      if (previous && branches.some((branch) => branch.id === previous)) return previous
      return defaultSelection()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchIds, canSelectAll])

  const setSelected = useCallback(
    (next: BranchSelection) => {
      if (next === 'all') {
        if (canSelectAll) setSelectedState('all')
        return
      }
      if (branches.some((branch) => branch.id === next)) setSelectedState(next)
    },
    [branches, canSelectAll],
  )

  const value = useMemo<BranchScopeValue>(() => {
    const selectedBranch = selected && selected !== 'all' ? branches.find((branch) => branch.id === selected) ?? null : null
    const allowedBranchIds = isTenantWide || branches.length === 0 ? null : branches.map((branch) => branch.id)
    return {
      branches,
      isTenantWide,
      isDemo: auth.isMock,
      canSelectAll,
      allowedBranchIds,
      selected,
      selectedBranchId: selected && selected !== 'all' ? selected : null,
      selectedBranch,
      setSelected,
    }
  }, [branches, isTenantWide, auth.isMock, canSelectAll, selected, setSelected])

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
