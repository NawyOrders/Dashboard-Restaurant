import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import SettingsPage from './SettingsPage'

describe('settings page', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('states whether a card has anything to save, and saves through the real endpoints', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const branch = (await api.listBranches({ pageSize: 100 })).items[0]
    const updateBranch = vi.spyOn(api, 'updateBranch')
    const updateDelivery = vi.spyOn(api, 'updateDeliverySettings')
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(
      <SettingsPage
        t={t}
        lang="ar"
        onToast={onToast}
        api={api}
        branch={branch}
        canManageBranch
        timeZoneId="Africa/Cairo"
      />,
    )

    await screen.findByLabelText(t.settingsPage.restaurantName)
    const branchCard = document.getElementById('settings-sec-branch')!
    const kitchenCard = document.getElementById('settings-sec-kitchen')!
    const saveButton = () => within(branchCard).getByRole('button', { name: t.settingsPage.save })

    // Nothing to save yet: the button is there, disabled, and says why.
    expect(saveButton()).toBeDisabled()
    expect(within(branchCard).getByText(t.settingsPage.noChanges)).toBeInTheDocument()

    // A card whose fields have no endpoint has no save button, only the badge.
    expect(within(kitchenCard).queryByRole('button', { name: t.settingsPage.save })).not.toBeInTheDocument()
    expect(within(kitchenCard).getByText(t.settingsPage.unsupported)).toBeInTheDocument()

    // Edit the name: the branch card becomes saveable and saves to the branch endpoint.
    const nameInput = screen.getByLabelText(t.settingsPage.restaurantName)
    await user.clear(nameInput)
    await user.type(nameInput, 'مطعم النيل')
    expect(saveButton()).toBeEnabled()

    await user.click(saveButton())
    await waitFor(() => expect(updateBranch).toHaveBeenCalledTimes(1))
    expect(updateBranch.mock.calls[0][0]).toBe(branch.id)
    expect(updateBranch.mock.calls[0][1]).toMatchObject({ nameAr: 'مطعم النيل' })
    await waitFor(() => expect(saveButton()).toBeDisabled())
    expect(within(branchCard).getByText(t.settingsPage.noChanges)).toBeInTheDocument()

    // The delivery fee goes to the delivery-settings endpoint, not the branch.
    const feeInput = screen.getByLabelText(t.settingsPage.deliveryFee)
    await user.clear(feeInput)
    await user.type(feeInput, '35')
    await user.click(saveButton())
    await waitFor(() => expect(updateDelivery).toHaveBeenCalledTimes(1))
    expect(updateDelivery.mock.calls[0][0]).toMatchObject({ baseDeliveryFee: 35 })

    expect(onToast).toHaveBeenCalledWith(t.settingsPage.saved)
  })

  it('leaves the loading state under StrictMode instead of waiting forever', async () => {
    // React's StrictMode mounts, unmounts and mounts again in dev. A load that
    // marks itself started before it resolves would never finish the second mount.
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const branch = (await api.listBranches({ pageSize: 100 })).items[0]
    const onToast = vi.fn()

    render(
      <StrictMode>
        <SettingsPage t={t} lang="ar" onToast={onToast} api={api} branch={branch} canManageBranch timeZoneId="Africa/Cairo" />
      </StrictMode>,
    )

    expect(await screen.findByLabelText(t.settingsPage.restaurantName)).toBeInTheDocument()
    expect(screen.queryByText(t.settingsPage.loading)).not.toBeInTheDocument()
    expect(onToast).not.toHaveBeenCalledWith(t.settingsPage.loadError, 'error')
  })

  it('uses time inputs (normalized from legacy values) and saves working hours to update the branch status', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const branch = (await api.listBranches({ pageSize: 100 })).items[0]
    const updateBranch = vi.spyOn(api, 'updateBranch')
    const onBranchSaved = vi.fn()
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(
      <SettingsPage
        t={t}
        lang="ar"
        onToast={onToast}
        api={api}
        branch={branch}
        canManageBranch
        timeZoneId="Africa/Cairo"
        onBranchSaved={onBranchSaved}
      />,
    )

    expect(screen.queryByRole('button', { name: t.settingsPage.save })).not.toBeInTheDocument()

    await screen.findByLabelText(t.settingsPage.restaurantName)
    const fromInputs = screen.getAllByLabelText(t.settingsPage.from) as HTMLInputElement[]
    const toInputs = screen.getAllByLabelText(t.settingsPage.to) as HTMLInputElement[]
    expect(fromInputs[0]).toHaveAttribute('type', 'time')
    expect(fromInputs[0]).toHaveValue('10:00')
    expect(toInputs[0]).toHaveValue('02:00')

    fireEvent.change(toInputs[0], { target: { value: '05:00' } })
    fireEvent.change(toInputs[1], { target: { value: '05:00' } })

    const hoursCard = document.getElementById('settings-sec-hours')!
    await user.click(within(hoursCard).getByRole('button', { name: t.settingsPage.save }))

    await waitFor(() => expect(updateBranch).toHaveBeenCalledTimes(1))
    const [, patch] = updateBranch.mock.calls[0]
    expect(patch.workingHours?.find((h) => h.dayOfWeek === 'Saturday')).toMatchObject({
      isClosed: false,
      openTime: '10:00',
      closeTime: '05:00',
      closesNextDay: true,
    })
    expect(onBranchSaved).toHaveBeenCalledTimes(1)
    expect(within(hoursCard).getByRole('button', { name: t.settingsPage.save })).toBeDisabled()
    expect(within(hoursCard).getByText(t.settingsPage.noChanges)).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(t.settingsPage.saved)
  })

  it('submits 2-step password change from the Security card and preserves current session', async () => {
    const t = translations.en
    const onToast = vi.fn()
    const user = userEvent.setup()
    const fetchMock = vi.fn<typeof fetch>()
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ isSuccess: true, data: { token: 'pw-token', expiresAtUtc: '2026-12-06T21:15:00Z' } }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ isSuccess: true, data: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    render(
      <SettingsPage
        t={t}
        lang="en"
        onToast={onToast}
        authSession={{ accessToken: 'access-jwt', isMock: false }}
      />,
    )

    const currentInput = screen.getByLabelText(t.settingsPage.currentPassword)
    const newInput = screen.getByLabelText(t.settingsPage.newPassword)
    expect(currentInput).toHaveAttribute('type', 'password')
    const showButtons = screen.getAllByRole('button', { name: t.auth.show })
    expect(showButtons).toHaveLength(3)
    await user.click(showButtons[0])
    expect(currentInput).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: t.auth.hide }))
    expect(currentInput).toHaveAttribute('type', 'password')

    await user.type(currentInput, 'OldPassword1!')
    await user.type(newInput, 'NewStrongPassword2@')
    await user.type(screen.getByLabelText(t.settingsPage.confirmPassword), 'NewStrongPassword2@')
    await user.click(screen.getByRole('button', { name: t.settingsPage.updatePassword }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(fetchMock.mock.calls[1][0]).toContain('/api/v2/auth/change-password')
    expect(fetchMock.mock.calls[1][1]?.credentials).toBe('include')
    const submittedBody = JSON.parse(fetchMock.mock.calls[1][1]?.body as string) as Record<string, unknown>
    expect(submittedBody).toMatchObject({
      passwordChangeToken: 'pw-token',
    })
    expect('currentRefreshToken' in submittedBody).toBe(false)
    expect(onToast).toHaveBeenCalledWith(t.settingsPage.passwordUpdated)
  })
})
