import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '../authContext'
import type { AssignedBranch } from '../auth'
import { createMockApi } from '../api/mockApi'
import { BranchScopeProvider } from '../branches/BranchScopeProvider'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import MenuManagePage, { type MenuSection } from './MenuManagePage'

const hoisted = vi.hoisted(() => ({ auth: null as AuthContextValue | null }))
vi.mock('../authContext', () => ({ useAuth: () => hoisted.auth }))

const t = translations.ar
const copy = manageCopy.ar
const BRANCH_NAME = 'فرع طنطا'
const branch: AssignedBranch = { id: '00000000-0000-4000-8000-0000000000b1', nameAr: BRANCH_NAME, nameEn: 'Tanta Branch' }
const otherBranch: AssignedBranch = { id: '00000000-0000-4000-8000-0000000000b2', nameAr: 'فرع المنصورة', nameEn: 'Mansoura Branch' }

function authValue(): AuthContextValue {
  return {
    user: { id: 'user-1', fullName: 'Owner', email: 'owner@example.test', roles: ['Owner'] },
    permissions: [],
    branchScope: { isTenantWide: false, branches: [branch] },
    isMock: false,
    hasPermission: () => false,
    hasAnyPermission: () => false,
    hasAllPermissions: () => false,
    canPerformAction: () => false,
  }
}

function setup(section: MenuSection = 'items') {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  const onSectionChange = vi.fn()
  const user = userEvent.setup()
  const view = render(
    <BranchScopeProvider>
      <MenuManagePage
        t={t}
        lang="ar"
        api={api}
        permissions={['menu.view', 'menu.edit']}
        uploadsEnabled={false}
        onToast={onToast}
        section={section}
        onSectionChange={onSectionChange}
      />
    </BranchScopeProvider>,
  )
  return { api, onToast, onSectionChange, user, view }
}

beforeEach(() => {
  localStorage.clear()
  hoisted.auth = authValue()
})

describe('merged menu page', () => {
  it('keeps items, categories and add-ons behind one entry and leaves the branch picker to the top bar', async () => {
    setup()
    // The top bar owns the branch picker; the page only explains what it scopes
    expect(screen.getByText(copy.menu.branchHint)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /فرع|branch/i })).not.toBeInTheDocument()

    const sections = screen.getByRole('navigation', { name: copy.menu.sections })
    expect(within(sections).getByRole('button', { name: copy.items.title })).toBeInTheDocument()
    expect(within(sections).getByRole('button', { name: copy.categories.title })).toBeInTheDocument()
    expect(within(sections).getByRole('button', { name: copy.addons.title })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: copy.items.title })).toBeInTheDocument()
  })

  it('switches sections without leaving the page', async () => {
    const { onSectionChange, user } = setup()
    const sections = screen.getByRole('navigation', { name: copy.menu.sections })
    await user.click(within(sections).getByRole('button', { name: copy.categories.title }))
    expect(onSectionChange).toHaveBeenCalledWith('categories')

    await user.click(within(sections).getByRole('button', { name: copy.addons.title }))
    expect(onSectionChange).toHaveBeenCalledWith('addons')
  })

  it('renders the categories section when it is the active section', async () => {
    setup('categories')
    expect(await screen.findByRole('heading', { name: copy.categories.title })).toBeInTheDocument()
  })

  it('shows an item that is unavailable in the selected branch as unavailable instead of hiding it', async () => {
    setup()
    // m1 is unavailable in the mock menu for the restaurant
    const card = (await screen.findByRole('heading', { name: 'ريش غنم مشوية' })).closest('li')
    expect(card).not.toBeNull()
    if (!card) return
    expect(within(card).getByText(copy.menu.unavailableInBranch)).toBeInTheDocument()
    const toggle = within(card).getByRole('switch', { name: new RegExp(copy.menu.availability) })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
  })

  it('writes availability for the selected branch through the existing endpoint', async () => {
    const { api, onToast, user } = setup()
    const update = vi.spyOn(api, 'updateMenuItemAvailability')

    const card = (await screen.findByRole('heading', { name: 'ريش غنم مشوية' })).closest('li')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('switch', { name: new RegExp(copy.menu.availability) }))
    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', branch.id, true))
    await waitFor(() => expect(within(card).getByText(copy.menu.available)).toBeInTheDocument())
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${copy.menu.available}`)
  })

  it('rolls the toggle back and explains when the availability write fails', async () => {
    const { api, onToast, user } = setup()
    vi.spyOn(api, 'updateMenuItemAvailability').mockRejectedValueOnce(new Error('nope'))

    const card = (await screen.findByRole('heading', { name: 'ريش غنم مشوية' })).closest('li')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('switch', { name: new RegExp(copy.menu.availability) }))
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(copy.menu.availabilityError, 'error'))
    expect(within(card).getByRole('switch', { name: new RegExp(copy.menu.availability) })).toHaveAttribute('aria-checked', 'false')
  })

  it('asks for a branch instead of guessing when the scope is tenant-wide', async () => {
    hoisted.auth = { ...authValue(), branchScope: { isTenantWide: true, branches: [] } }
    setup()
    expect(await screen.findByText('ريش غنم مشوية')).toBeInTheDocument()
    expect(screen.getAllByText(copy.menu.branchRequired).length).toBeGreaterThan(0)
    expect(screen.queryByRole('switch', { name: new RegExp(copy.menu.availability) })).not.toBeInTheDocument()
  })

  it('lets the user pick a branch inline when the scope is all branches', async () => {
    hoisted.auth = { ...authValue(), branchScope: { isTenantWide: false, branches: [branch, otherBranch] } }
    const { user } = setup()
    // The scope defaults to every branch, so availability needs an explicit pick
    const picker = await screen.findByRole('group', { name: copy.menu.branchRequired })
    expect(screen.queryByRole('switch', { name: new RegExp(copy.menu.availability) })).not.toBeInTheDocument()
    await user.click(within(picker).getByRole('button', { name: BRANCH_NAME }))
    await waitFor(() => expect(screen.getAllByRole('switch', { name: new RegExp(copy.menu.availability) }).length).toBeGreaterThan(0))
  })
})
