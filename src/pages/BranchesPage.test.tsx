import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { PERMISSIONS } from '../authz'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import BranchesPage from './BranchesPage'

const t = translations.en
const b = manageCopy.en.branches
const ALL = [PERMISSIONS.branchesView, PERMISSIONS.branchesManage]

function setup(permissions: readonly string[] = ALL) {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  render(<BranchesPage t={t} lang="en" api={api} permissions={permissions} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

describe('branches screen', () => {
  it('shows no access without branch permissions', async () => {
    setup([PERMISSIONS.menuView])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
  })

  it('lists branches and hides write controls for view-only users', async () => {
    setup([PERMISSIONS.branchesView])
    expect(await screen.findByText('Main Branch')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: b.add })).toBeNull()
    expect(screen.getByLabelText(b.baseFee)).toBeDisabled()
  })

  it('validates required fields, then creates a branch', async () => {
    const { api, user, onToast } = setup()
    const create = vi.spyOn(api, 'createBranch')
    await user.click(await screen.findByRole('button', { name: b.add }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getAllByRole('button', { name: manageCopy.en.save })[0])
    expect(await within(dialog).findByText(b.invalid)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText(b.nameAr), 'فرع جديد')
    await user.type(within(dialog).getByLabelText(b.nameEn), 'New Branch')
    await user.type(within(dialog).getByLabelText(b.address), '5 Nile St')
    await user.click(within(dialog).getAllByRole('button', { name: manageCopy.en.save })[0])
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create.mock.calls[0][0]).toMatchObject({ nameEn: 'New Branch', address: '5 Nile St' })
    expect(await screen.findByText('New Branch')).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(manageCopy.en.saved)
  })

  it('saves delivery settings', async () => {
    const { api, user, onToast } = setup()
    const update = vi.spyOn(api, 'updateDeliverySettings')
    const base = await screen.findByLabelText(b.baseFee)
    await user.clear(base)
    await user.type(base, '25')
    await user.click(screen.getByRole('button', { name: b.saveDelivery }))
    await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ baseDeliveryFee: 25 })))
    expect(onToast).toHaveBeenCalledWith(manageCopy.en.saved)
  })

  it('toggles a branch between closed and open now and notifies shell', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const listed = await api.listBranches({ pageSize: 100 })
    await api.updateBranch(listed.items[0].id, { status: 'TemporarilyClosed' })
    const update = vi.spyOn(api, 'updateBranch')
    const onChanged = vi.fn()
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(<BranchesPage t={t} lang="en" api={api} permissions={ALL} timeZoneId="Africa/Cairo" onChanged={onChanged} onToast={onToast} />)

    const openBtn = await screen.findByRole('button', { name: b.openNowAction })
    await user.click(openBtn)

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0][1]).toMatchObject({ status: 'Open' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    const closeBtn = await screen.findByRole('button', { name: b.closeBranchAction })
    await user.click(closeBtn)

    await waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(update.mock.calls[1][1]).toEqual({ status: 'TemporarilyClosed' })
  })
})
