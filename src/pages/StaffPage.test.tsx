import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import StaffPage from './StaffPage'

const t = translations.en
const s = manageCopy.en.staff

function setup(
  roles: readonly string[] = ['Owner'],
  currentUserId = '00000000-0000-7000-8000-0000000000a1',
  seed?: (api: ReturnType<typeof createMockApi>) => Promise<void>,
) {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  const ready = seed ? seed(api) : Promise.resolve()
  return ready.then(() => {
    render(<StaffPage t={t} lang="en" api={api} roles={roles} currentUserId={currentUserId} onToast={onToast} />)
    return { api, onToast, user: userEvent.setup() }
  })
}

describe('staff screen', () => {
  it('blocks non-owner roles (Owner only)', async () => {
    await setup(['BranchManager'])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
  })

  it('lists staff for Owner and hides deactivate/delete for Owner and self', async () => {
    await setup(['Owner'], '00000000-0000-7000-8000-0000000000a1')
    expect(await screen.findByText('Demo Owner')).toBeInTheDocument()
    const ownerCard = screen.getByText('Demo Owner').closest('li')!
    expect(within(ownerCard).queryByRole('button', { name: s.deactivate })).toBeNull()
    expect(within(ownerCard).queryByRole('button', { name: manageCopy.en.delete })).toBeNull()
  })

  it('validates the invitation, then invites and shows it under Invitations tab', async () => {
    const { api, user, onToast } = await setup()
    const invite = vi.spyOn(api, 'inviteStaff')
    await user.click(await screen.findByRole('button', { name: s.invite }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(s.invalid)).toBeInTheDocument()
    expect(invite).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText(s.fullName), 'Sara Ali')
    await user.type(within(dialog).getByLabelText(s.email), 'sara@example.com')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(invite).toHaveBeenCalledTimes(1))
    expect(invite.mock.calls[0][0]).toMatchObject({ fullName: 'Sara Ali', email: 'sara@example.com' })
    expect(await screen.findByText('Sara Ali')).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(s.invited)
  })

  it('resends and cancels a pending invitation with 60s cooldown and confirm step', async () => {
    const { api, user, onToast } = await setup(['Owner'], '00000000-0000-7000-8000-0000000000a1', async (seedApi) => {
      await seedApi.inviteStaff({
        fullName: 'Omar Z',
        email: 'omar@example.com',
        roleId: (await seedApi.listRoles()).find((r) => r.kind !== 'Owner')!.id,
        branchIds: [(await seedApi.listBranches()).items[0].id],
      })
      const baseList = seedApi.listStaffInvitations.bind(seedApi)
      let firstLoad = true
      vi.spyOn(seedApi, 'listStaffInvitations').mockImplementation(async (query, signal) => {
        const result = await baseList(query, signal)
        if (firstLoad) {
          firstLoad = false
          return {
            ...result,
            items: result.items.map((item) => ({
              ...item,
              lastSentAtUtc: new Date(Date.now() - 61_000).toISOString(),
            })),
          }
        }
        return result
      })
    })
    const resend = vi.spyOn(api, 'resendStaffInvitation')
    const cancel = vi.spyOn(api, 'cancelStaffInvitation')

    await user.click(await screen.findByRole('tab', { name: /Invitations/ }))
    const card = (await screen.findByText('Omar Z')).closest('li')!
    const resendBtn = within(card).getByRole('button', { name: s.resend })
    expect(resendBtn).toBeEnabled()
    await user.click(resendBtn)
    await waitFor(() => expect(resend).toHaveBeenCalledTimes(1))
    expect(onToast).toHaveBeenCalledWith(s.resent)

    const updatedCard = (await screen.findByText('Omar Z')).closest('li')!
    const cooldownBtn = within(updatedCard).getByRole('button', { name: new RegExp(s.resendWait) })
    expect(cooldownBtn).toBeDisabled()

    await user.click(within(updatedCard).getByRole('button', { name: s.cancelInvitation }))
    expect(cancel).not.toHaveBeenCalled()
    await user.click(within(updatedCard).getByRole('button', { name: s.confirmCancelInvitation }))
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1))
    expect(onToast).toHaveBeenCalledWith(s.invitationCancelled)
  })

  it('edits staff member details atomically via PATCH', async () => {
    const { api, user, onToast } = await setup()
    const updateStaff = vi.spyOn(api, 'updateStaff')
    const card = (await screen.findByText('Nour Hassan')).closest('li')!
    await user.click(within(card).getByRole('button', { name: manageCopy.en.edit }))
    const dialog = await screen.findByRole('dialog')
    const nameInput = within(dialog).getByLabelText(s.fullName)
    await user.clear(nameInput)
    await user.type(nameInput, 'Nour Hassan Updated')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(updateStaff).toHaveBeenCalledTimes(1))
    expect(updateStaff.mock.calls[0][1]).toMatchObject({ fullName: 'Nour Hassan Updated' })
    expect(await screen.findByText('Nour Hassan Updated')).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(s.staffUpdated)
  })

  it('edits branches and keeps at least one selected', async () => {
    const { api, user, onToast } = await setup()
    const update = vi.spyOn(api, 'updateStaffBranches')
    const card = (await screen.findByText('Nour Hassan')).closest('li')!
    await user.click(within(card).getByRole('button', { name: s.editBranches }))
    const dialog = await screen.findByRole('dialog')
    const branch = within(dialog).getByRole('checkbox', { name: /Main Branch/ })
    expect(branch).toBeChecked()
    await user.click(branch)
    expect(within(dialog).getByText(s.atLeastOneBranch)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: manageCopy.en.save })).toBeDisabled()
    await user.click(branch)
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0][1]).toHaveLength(1)
    expect(onToast).toHaveBeenCalledWith(s.branchesUpdated)
  })

  it('deactivates and reactivates active staff with confirm step, and soft-deletes', async () => {
    const { api, user, onToast } = await setup()
    const deactivate = vi.spyOn(api, 'deactivateStaff')
    const reactivate = vi.spyOn(api, 'reactivateStaff')
    const remove = vi.spyOn(api, 'deleteStaff')

    const card = (await screen.findByText('Nour Hassan')).closest('li')!
    await user.click(within(card).getByRole('button', { name: s.deactivate }))
    expect(deactivate).not.toHaveBeenCalled()
    await user.click(within(card).getByRole('button', { name: s.confirmDeactivate }))
    await waitFor(() => expect(deactivate).toHaveBeenCalledTimes(1))
    expect(onToast).toHaveBeenCalledWith(s.deactivated)

    const updatedCard = (await screen.findByText('Nour Hassan')).closest('li')!
    await user.click(within(updatedCard).getByRole('button', { name: s.reactivate }))
    await waitFor(() => expect(reactivate).toHaveBeenCalledTimes(1))
    expect(onToast).toHaveBeenCalledWith(s.reactivated)

    const activeCard = (await screen.findByText('Nour Hassan')).closest('li')!
    await user.click(within(activeCard).getByRole('button', { name: manageCopy.en.delete }))
    expect(remove).not.toHaveBeenCalled()
    await user.click(within(activeCard).getByRole('button', { name: manageCopy.en.confirmDelete }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByText('Nour Hassan')).toBeNull())
  })
})
