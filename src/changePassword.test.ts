import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from './auth'
import { changePasswordTwoStep } from './changePassword'

const fetchMock = vi.fn<typeof fetch>()

function respond(body: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('2-step staff password change', () => {
  it('validates complexity, mismatch, and difference from current password before networking', async () => {
    await expect(
      changePasswordTwoStep('access-jwt', {
        currentPassword: 'OldPassword1!',
        newPassword: 'OldPassword1!',
        confirmPassword: 'OldPassword1!',
      }),
    ).rejects.toMatchObject({ code: 'differentFromCurrent' })

    await expect(
      changePasswordTwoStep('access-jwt', {
        currentPassword: 'OldPassword1!',
        newPassword: 'NewStrongPassword2@',
        confirmPassword: 'DifferentPassword2@',
      }),
    ).rejects.toMatchObject({ code: 'mismatch' })

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('requests a 5-minute token then submits password change with credentials included and no currentRefreshToken', async () => {
    respond({
      isSuccess: true,
      statusCode: 200,
      data: { token: 'short-lived-token', expiresAtUtc: '2026-12-06T21:15:00Z' },
    })
    respond({ isSuccess: true, statusCode: 200, data: null })

    await changePasswordTwoStep('access-jwt', {
      currentPassword: 'OldPassword1!',
      newPassword: 'NewStrongPassword2@',
      confirmPassword: 'NewStrongPassword2@',
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe(`${API_BASE_URL}/api/v1/auth/change-password/token`)
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer access-jwt' })

    expect(fetchMock.mock.calls[1][0]).toBe(`${API_BASE_URL}/api/v2/auth/change-password`)
    expect(fetchMock.mock.calls[1][1]?.credentials).toBe('include')
    expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({
      passwordChangeToken: 'short-lived-token',
      currentPassword: 'OldPassword1!',
      newPassword: 'NewStrongPassword2@',
      confirmPassword: 'NewStrongPassword2@',
    })
  })

  it('maps server error codes such as Auth.InvalidCurrentPassword', async () => {
    respond({
      isSuccess: true,
      statusCode: 200,
      data: { token: 'short-lived-token', expiresAtUtc: '2026-12-06T21:15:00Z' },
    })
    respond({ isSuccess: false, errors: { 'Auth.InvalidCurrentPassword': 'Wrong password' } }, 401)

    await expect(
      changePasswordTwoStep('access-jwt', {
        currentPassword: 'WrongPassword1!',
        newPassword: 'NewStrongPassword2@',
        confirmPassword: 'NewStrongPassword2@',
      }),
    ).rejects.toMatchObject({ code: 'unauthorized', serverCode: 'Auth.InvalidCurrentPassword' })
  })
})
