import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
const STORAGE_PREFIX = 'nawy.selectedBranch:'

function readStoredBranch(key: string): BranchSelection | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw && raw.trim() ? raw : null
  } catch {
    return null
  }
}

function writeStoredBranch(key: string, value: BranchSelection | null): void {
  try {
    if (value) window.localStorage.setItem(key, value)
    else window.localStorage.removeItem(key)
  } catch {
    // Storage may be blocked in restricted browser contexts.
  }
}

export function BranchScopeProvider({ children, api = null }: { children: ReactNode; api?: Api | null }) {
  const auth = useAuth()
  const isTenantWide = auth.isMock ? true : auth.branchScope.isTenantWide
  const storageKey = `${STORAGE_PREFIX}${auth.user.id}:${auth.isMock ? 'mock' : 'live'}`
  const [ownerBranches, setOwnerBranches] = useState<AssignedBranch[]>([])
  const [resolvedOwnerApi, setResolvedOwnerApi] = useState<Api | null>(null)

  // Owner login returns branchScope { isTenantWide: true, branches: [] }; fetch tenant branches so Owner can filter by branch.
  const needsOwnerBranches = isTenantWide && !auth.isMock && auth.branchScope.branches.length === 0 && Boolean(api)
  const waitingForOwnerBranches = needsOwnerBranches && resolvedOwnerApi !== api

  useEffect(() => {
    if (!needsOwnerBranches || !api) {
      setOwnerBranches([])
      setResolvedOwnerApi(null)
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
        setResolvedOwnerApi(api)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setOwnerBranches([])
        setResolvedOwnerApi(api)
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

  const resolveValidSelection = useCallback(
    (candidate: BranchSelection | null): BranchSelection | null => {
      if (candidate === 'all') return canSelectAll ? 'all' : defaultSelection()
      if (candidate && branches.some((branch) => branch.id === candidate)) return candidate
      return defaultSelection()
    },
    [branches, canSelectAll, defaultSelection],
  )

  const [selected, setSelectedState] = useState<BranchSelection | null>(() => {
    const stored = readStoredBranch(storageKey)
    // Preserve stored branch while Owner's branches are still loading from the API.
    if (waitingForOwnerBranches && stored) return stored
    return resolveValidSelection(stored)
  })

  const prevStorageKeyRef = useRef(storageKey)
  // A refreshed context may drop a branch: fall back to a still-valid selection once branches are loaded.
  useEffect(() => {
    const keyChanged = prevStorageKeyRef.current !== storageKey
    prevStorageKeyRef.current = storageKey
    if (waitingForOwnerBranches) return
    const stored = readStoredBranch(storageKey)
    setSelectedState((previous) => {
      const next = resolveValidSelection(keyChanged ? stored : (previous ?? stored))
      writeStoredBranch(storageKey, next)
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, branchIds, canSelectAll, waitingForOwnerBranches])

  const setSelected = useCallback(
    (next: BranchSelection) => {
      if (next === 'all') {
        if (canSelectAll) {
          setSelectedState('all')
          writeStoredBranch(storageKey, 'all')
        }
        return
      }
      if (branches.some((branch) => branch.id === next)) {
        setSelectedState(next)
        writeStoredBranch(storageKey, next)
      }
    },
    [branches, canSelectAll, storageKey],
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
