import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '../authContext'
import type { AssignedBranch } from '../auth'
import { BranchScopeProvider } from './BranchScopeProvider'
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
    expect(screen.getByRole('option', { name: 'All assigned branches' })).toBeInTheDocument()
  })

  it('does not offer an all-branches option without tenant-wide scope', () => {
    hoisted.auth = authValue({ branchScope: { isTenantWide: false, branches: [b1, b2] } })
    renderSelector()
    expect(screen.queryByRole('option', { name: 'All assigned branches' })).not.toBeInTheDocument()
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
})