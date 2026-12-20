import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from './auth'
import { AcceptInvitation } from './components/AcceptInvitation'
import { acceptInvitation, verifyInvitation } from './invitation'

const fetchMock = vi.fn<typeof fetch>()

function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  window.history.replaceState({}, '', '/invitation?token=raw-invite-token')
})

describe('invitation client', () => {
  it('verifies an invitation token via GET /api/v1/auth/invitations/verify', async () => {
    respond({
      isSuccess: true,
      statusCode: 200,
      data: {
        fullName: 'Karim Mostafa',
        email: 'karim@burgerhouse.com',
        roleName: 'BranchManager',
        expiresAtUtc: '2026-12-08T20:00:00Z',
      },
    })
    const result = await verifyInvitation('raw-invite-token')
    expect(result).toMatchObject({ fullName: 'Karim Mostafa', roleName: 'BranchManager' })
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `${API_BASE_URL}/api/v1/auth/invitations/verify?token=raw-invite-token`,
    )
  })

  it('maps expired invitation token server code', async () => {
    respond({ isSuccess: false, errors: { 'StaffInvitation.TokenExpired': 'Expired' } }, 422)
    await expect(verifyInvitation('old-token')).rejects.toMatchObject({
      code: 'validation',
      serverCode: 'StaffInvitation.TokenExpired',
    })
  })

  it('validates password complexity locally before accepting', async () => {
    await expect(
      acceptInvitation({ token: 't', newPassword: 'weak', confirmPassword: 'weak' }),
    ).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('submits POST /api/v1/auth/invitations/accept', async () => {
    respond({ isSuccess: true, statusCode: 200, data: null })
    await acceptInvitation({
      token: 'raw-invite-token',
      newPassword: 'StrongPassword1!',
      confirmPassword: 'StrongPassword1!',
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/invitations/accept`)
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(init!.body as string)).toEqual({
      token: 'raw-invite-token',
      newPassword: 'StrongPassword1!',
      confirmPassword: 'StrongPassword1!',
    })
  })
})

describe('AcceptInvitation screen', () => {
  it('verifies token on mount, renders invitee info, and activates account', async () => {
    respond({
      isSuccess: true,
      statusCode: 200,
      data: {
        fullName: 'Karim Mostafa',
        email: 'karim@burgerhouse.com',
        roleName: 'BranchManager',
        expiresAtUtc: '2026-12-08T20:00:00Z',
      },
    })
    const onDone = vi.fn()
    const user = userEvent.setup()
    render(<AcceptInvitation lang="en" onToggleLang={vi.fn()} onDone={onDone} />)

    expect(await screen.findByText('Karim Mostafa')).toBeInTheDocument()
    expect(screen.getByText(/BranchManager/)).toBeInTheDocument()

    const passwordInput = screen.getByLabelText('New password')
    expect(passwordInput).toHaveAttribute('type', 'password')
    const showButtons = screen.getAllByRole('button', { name: 'Show' })
    expect(showButtons).toHaveLength(2)
    await user.click(showButtons[0])
    expect(passwordInput).toHaveAttribute('type', 'text')

    respond({ isSuccess: true, statusCode: 200, data: null })
    await user.type(passwordInput, 'StrongPassword1!')
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPassword1!')
    await user.click(screen.getByRole('button', { name: 'Activate account' }))

    expect(await screen.findByText('Your account is active')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to sign in' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
  })

  it('shows password errors while typing, before submit, in the fixed error colour', async () => {
    respond({
      isSuccess: true,
      statusCode: 200,
      data: {
        fullName: 'Karim Mostafa',
        email: 'karim@burgerhouse.com',
        roleName: 'BranchManager',
        expiresAtUtc: '2026-12-08T20:00:00Z',
      },
    })
    const user = userEvent.setup()
    render(<AcceptInvitation lang="en" onToggleLang={vi.fn()} onDone={vi.fn()} />)
    await screen.findByText('Karim Mostafa')

    const passwordInput = screen.getByLabelText('New password')
    const confirmInput = screen.getByLabelText('Confirm password')

    // Nothing is flagged before the user types.
    expect(passwordInput).toHaveAttribute('aria-invalid', 'false')

    // A weak password is flagged as soon as it is typed, with no submit.
    await user.type(passwordInput, 'weak')
    const weakMessage = await screen.findByText('That password is not strong enough.')
    expect(weakMessage).toBeInTheDocument()
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true')
    expect(passwordInput.className).toContain('--c-error-600')

    // A matching confirm does not complain yet.
    await user.type(confirmInput, 'weak')
    expect(screen.queryByText('The passwords do not match.')).not.toBeInTheDocument()

    // Fixing the password clears the error live and the mismatch surfaces.
    await user.clear(passwordInput)
    await user.type(passwordInput, 'StrongPass1!')
    await waitFor(() =>
      expect(screen.queryByText('That password is not strong enough.')).not.toBeInTheDocument(),
    )
    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument()
    expect(confirmInput).toHaveAttribute('aria-invalid', 'true')

    // A failed submit does not fire a request while a field is still wrong.
    await user.click(screen.getByRole('button', { name: 'Activate account' }))
    expect(fetchMock).toHaveBeenCalledTimes(1) // only the verify call
  })
})
