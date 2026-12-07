import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Api } from '../api/Api'
import type { AuthContextValue } from '../authContext'
import type { AssignedBranch } from '../auth'
import { BranchScopeProvider, useBranchScope } from './BranchScopeProvider'
import { BranchSelector } from './BranchSelector'

const hoisted = vi.hoisted(() => ({ auth: null as AuthContextValue | null }))
vi.mock('../authContext', () => ({ useAuth: () => hoisted.auth }))

const b1: AssignedBranch = { id: '00000000-0000-4000-8000-0000000000b1', nameAr: 'فرع أ', nameEn: 'Branch A' }
const b2: AssignedBranch = { id: '00000000-0000-4000-8000-0000000000b2', nameAr: 'فرع ب', nameEn: 'Branch B' }

function authValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: { id: 'user-1', fullName: 'Owner', email: 'owner@example.test', roles: ['Owner'] },
    permissions: [],
    branchScope: { isTenantWide: false, branches: [b1] },
    isMock: false,
    hasPermission: () => false,
    hasAnyPermission: () => false,
    hasAllPermissions: () => false,
    canPerformAction: () => false,
    ...overrides,
  }
}

function renderSelector() {
  return render(
    <BranchScopeProvider>
      <BranchSelector lang="en" />
    </BranchScopeProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  hoisted.auth = authValue()
})

describe('BranchSelector', () => {
  it('renders nothing outside a branch scope provider', () => {
    const { container } = render(<BranchSelector lang="en" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows a single assigned branch without a dropdown', () => {
    renderSelector()
    expect(screen.getByText('Branch A')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('offers the all-branches option only when the context allows it', () => {
    hoisted.auth = authValue({
      branchScope: { isTenantWide: true, branches: [b1, b2] },
    })
    renderSelector()
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement
    expect(select.value).toBe('all')
    expect(screen.getByRole('option', { name: 'All branches' })).toBeInTheDocument()
  })

  it('does not offer all-branches when the user has only a single assigned branch', () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1] } })
    renderSelector()
    expect(screen.queryByRole('option', { name: 'All branches' })).not.toBeInTheDocument()
  })

  it('offers the all-branches option and exposes allowedBranchIds when assigned multiple branches', () => {
    function Probe() {
      const scope = useBranchScope()
      return <span data-testid="scope-probe">{`${scope.selected}|${scope.selectedBranchId ?? 'null'}|${scope.allowedBranchIds?.join(',') ?? 'all'}`}</span>
    }
    hoisted.auth = authValue({
      branchScope: { isTenantWide: false, branches: [b1, { ...b2, isPrimary: true }] },
    })
    render(
      <BranchScopeProvider>
        <BranchSelector lang="en" />
        <Probe />
      </BranchScopeProvider>,
    )
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement
    expect(select.value).toBe('all')
    expect(screen.getByRole('option', { name: 'All branches' })).toBeInTheDocument()
    expect(screen.getByTestId('scope-probe')).toHaveTextContent(`all|null|${b1.id},${b2.id}`)
  })

  it('loads tenant branches for Owner and renders sidebar variant', async () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: true, branches: [] } })
    const api = {
      listBranches: vi.fn(async () => ({
        items: [
          { ...b2, isActive: true, sortOrder: 2 },
          { ...b1, isActive: true, sortOrder: 1 },
        ],
        totalCount: 2,
        page: 1,
        pageSize: 100,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      })),
    } as unknown as Api

    render(
      <BranchScopeProvider api={api}>
        <BranchSelector lang="en" variant="sidebar" />
      </BranchScopeProvider>,
    )

    const select = (await screen.findByRole('combobox', { name: 'Branch' })) as HTMLSelectElement
    expect(select.value).toBe('all')
    expect(screen.getByRole('option', { name: 'All branches' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Branch A' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Branch B' })).toBeInTheDocument()
  })

  it('switches the selected branch and clamps to a still-assigned one', async () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1, b2] } })
    const view = renderSelector()
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement
    await userEvent.selectOptions(select, b2.id)
    expect(select.value).toBe(b2.id)

    // A refreshed context drops Branch B
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1] } })
    view.rerender(
      <BranchScopeProvider>
        <BranchSelector lang="en" />
      </BranchScopeProvider>,
    )
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText('Branch A')).toBeInTheDocument()
  })

  it('marks demo branch data and only uses it in mock mode', () => {
    hoisted.auth = authValue({ isMock: true, branchScope: { isTenantWide: false, branches: [] } })
    renderSelector()
    expect(screen.getByRole('combobox', { name: 'Branch' })).toBeInTheDocument()
    expect(screen.getByText('Preview data')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Damietta Branch' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Mohandessin Branch' })).toBeInTheDocument()
  })

  it('renders topbar variant cleanly for multi-branch scopes', () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1, b2] } })
    render(
      <BranchScopeProvider>
        <BranchSelector lang="en" variant="topbar" />
      </BranchScopeProvider>,
    )
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement
    expect(select.value).toBe('all')
    expect(screen.getByRole('option', { name: 'All branches' })).toBeInTheDocument()
  })

  it('persists the selected branch across remounts for assigned and async Owner scopes', async () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1, b2] } })
    const first = renderSelector()
    const select = screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement
    await userEvent.selectOptions(select, b2.id)
    expect(select.value).toBe(b2.id)
    first.unmount()

    renderSelector()
    expect((screen.getByRole('combobox', { name: 'Branch' }) as HTMLSelectElement).value).toBe(b2.id)

    // Also persists when Owner branches load asynchronously after reload
    const api = {
      listBranches: vi.fn(async () => ({
        items: [
          { ...b1, isActive: true, sortOrder: 0 },
          { ...b2, isActive: true, sortOrder: 1 },
        ],
        totalCount: 2,
        page: 1,
        pageSize: 100,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      })),
    } as unknown as Api
    hoisted.auth = authValue({ user: { id: 'owner-1', fullName: 'Owner', email: 'o@example.test', roles: ['Owner'] }, branchScope: { isTenantWide: true, branches: [] } })
    const ownerFirst = render(
      <BranchScopeProvider api={api}>
        <BranchSelector lang="en" />
      </BranchScopeProvider>,
    )
    const ownerSelect = (await screen.findByRole('combobox', { name: 'Branch' })) as HTMLSelectElement
    await userEvent.selectOptions(ownerSelect, b2.id)
    expect(ownerSelect.value).toBe(b2.id)
    ownerFirst.unmount()

    render(
      <BranchScopeProvider api={api}>
        <BranchSelector lang="en" />
      </BranchScopeProvider>,
    )
    const ownerReloaded = (await screen.findByRole('combobox', { name: 'Branch' })) as HTMLSelectElement
    expect(ownerReloaded.value).toBe(b2.id)
  })
})