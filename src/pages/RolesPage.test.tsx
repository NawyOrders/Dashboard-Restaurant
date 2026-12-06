import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { PERMISSIONS } from '../authz'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import RolesPage from './RolesPage'

const t = translations.en
const r = manageCopy.en.roles
const ALL = [PERMISSIONS.rolesView, PERMISSIONS.rolesManage]

function setup(permissions: readonly string[] = ALL) {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  render(<RolesPage t={t} lang="en" api={api} permissions={permissions} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

describe('roles screen', () => {
  it('shows no access without roles permissions', async () => {
    setup([PERMISSIONS.staffManage])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
  })

  it('hides mutations for view-only users', async () => {
    setup([PERMISSIONS.rolesView])
    expect(await screen.findByText('OrderStaff')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: r.add })).toBeNull()
    expect(screen.queryByRole('button', { name: manageCopy.en.edit })).toBeNull()
  })

  it('lists roles and offers no edit for protected ones', async () => {
    setup()
    expect(await screen.findByText('OrderStaff')).toBeInTheDocument()
    const owner = screen.getByText('Owner', { selector: 'h3' }).closest('li')!
    expect(within(owner).queryByRole('button', { name: manageCopy.en.edit })).toBeNull()
  })

  it('validates, creates a custom role with chosen permissions, then edits and deletes it', async () => {
    const { api, user, onToast } = setup()
    const create = vi.spyOn(api, 'createRole')
    await user.click(await screen.findByRole('button', { name: r.add }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(r.templates)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: r.templatesBlank }))

    const save = within(dialog).getByRole('button', { name: manageCopy.en.save })
    expect(save).toBeDisabled()
    await user.type(within(dialog).getByLabelText(r.name), 'Cashier')
    expect(save).toBeDisabled()
    expect(within(dialog).getByText(r.permissionsRequired)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: /Orders/ }))
    await user.click(within(dialog).getByText('View Orders'))
    expect(create).not.toHaveBeenCalled()
    expect(save).toBeEnabled()

    await user.click(save)
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create.mock.calls[0][0]).toMatchObject({ name: 'Cashier', permissionKeys: [PERMISSIONS.ordersView] })
    expect(onToast).toHaveBeenCalledWith(manageCopy.en.saved)

    const replace = vi.spyOn(api, 'replaceRolePermissions')
    const remove = vi.spyOn(api, 'deleteRole')
    const card = (await screen.findByText('Cashier', { selector: 'h3' })).closest('li')!
    await user.click(within(card).getByRole('button', { name: manageCopy.en.edit }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText(r.name)).toHaveValue('Cashier')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))

    const card2 = (await screen.findByText('Cashier', { selector: 'h3' })).closest('li')!
    await user.click(within(card2).getByRole('button', { name: manageCopy.en.edit }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.delete }))
    expect(remove).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.confirmDelete }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1))
  })

  it('pre-fills name and permissions from a template', async () => {
    const { api, user } = setup()
    const create = vi.spyOn(api, 'createRole')
    await user.click(await screen.findByRole('button', { name: r.add }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /Order Staff \/ Cashier/ }))
    expect(within(dialog).getByLabelText(r.name)).toHaveValue('Order Staff / Cashier')

    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    const template = (await api.listRoleTemplates()).find((item) => item.key === 'order-staff')!
    expect(create.mock.calls[0][0]).toMatchObject({ name: 'Order Staff / Cashier', permissionKeys: template.permissionKeys })
  })

  it('auto-selects dependencies and clears dependents', async () => {
    const { api, user } = setup()
    const create = vi.spyOn(api, 'createRole')
    await user.click(await screen.findByRole('button', { name: r.add }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: r.templatesBlank }))
    await user.type(within(dialog).getByLabelText(r.name), 'Canceller')

    await user.click(within(dialog).getByRole('button', { name: /Orders/ }))
    await user.click(within(dialog).getByText('Cancel Orders'))
    const requires = within(dialog).getAllByText(new RegExp(`^${r.dependsOn}`))
    expect(requires.length).toBeGreaterThan(0)
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(new Set(create.mock.calls[0][0].permissionKeys)).toEqual(
      new Set([PERMISSIONS.ordersCancel, PERMISSIONS.ordersView, PERMISSIONS.ordersStatusUpdate]),
    )

    const card = (await screen.findByText('Canceller', { selector: 'h3' })).closest('li')!
    await user.click(within(card).getByRole('button', { name: manageCopy.en.edit }))
    const editDialog = await screen.findByRole('dialog')
    await user.click(within(editDialog).getByRole('button', { name: /Orders/ }))
    await user.click(within(editDialog).getByText('View Orders'))
    const save = within(editDialog).getByRole('button', { name: manageCopy.en.save })
    expect(save).toBeDisabled()
    expect(within(editDialog).getByText(r.permissionsRequired)).toBeInTheDocument()
  })

  it('collapses groups by default, supports select all while collapsed, and expands on click or search', async () => {
    const { api, user } = setup()
    const create = vi.spyOn(api, 'createRole')
    await user.click(await screen.findByRole('button', { name: r.add }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: r.templatesBlank }))
    await user.type(within(dialog).getByLabelText(r.name), 'Orders Team')

    const ordersHeader = within(dialog).getByRole('button', { name: /Orders/ })
    expect(ordersHeader).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).queryByText('View Orders')).toBeNull()

    const ordersGroup = within(dialog).getByText('Orders').closest('fieldset')!
    await user.click(within(ordersGroup).getByRole('checkbox', { name: r.selectAll }))
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(new Set(create.mock.calls[0][0].permissionKeys)).toEqual(
      new Set([
        PERMISSIONS.ordersView,
        PERMISSIONS.ordersReceive,
        PERMISSIONS.ordersAccept,
        PERMISSIONS.ordersReject,
        PERMISSIONS.ordersStatusUpdate,
        PERMISSIONS.ordersCancel,
      ]),
    )
  })
})
