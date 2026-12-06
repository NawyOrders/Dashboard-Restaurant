import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './auth'
import { extractKnownErrorCodeFromBody } from './errorMessages'
import { isStrongPassword } from './setPassword'

export type ChangePasswordErrorCode =
  | 'validation'
  | 'differentFromCurrent'
  | 'mismatch'
  | 'unauthorized'
  | 'forbidden'
  | 'conflict'
  | 'rateLimited'
  | 'network'
  | 'timeout'
  | 'service'
  | 'invalidResponse'
  | 'configuration'

export class ChangePasswordError extends Error {
  constructor(
    public readonly code: ChangePasswordErrorCode,
    public readonly serverCode: string | null = null,
  ) {
    super(code)
    this.name = 'ChangePasswordError'
  }
}

export type ChangePasswordInput = {
  currentPassword: string
  newPassword: string
  confirmPassword: string
  currentRefreshToken?: string | null
}

export type PasswordChangeToken = {
  token: string
  expiresAtUtc: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function statusToCode(status: number): ChangePasswordErrorCode {
  if (status === 400 || status === 422) return 'validation'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 409) return 'conflict'
  if (status === 429) return 'rateLimited'
  return 'service'
}

export function validateChangePassword(input: ChangePasswordInput): void {
  if (!input.currentPassword) throw new ChangePasswordError('validation')
  if (!isStrongPassword(input.newPassword)) throw new ChangePasswordError('validation')
  if (input.newPassword === input.currentPassword) throw new ChangePasswordError('differentFromCurrent')
  if (input.newPassword !== input.confirmPassword) throw new ChangePasswordError('mismatch')
}

async function postAuthed(
  path: string,
  accessToken: string,
  body?: object,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!API_BASE_URL) throw new ChangePasswordError('configuration')
  if (!accessToken.trim()) throw new ChangePasswordError('unauthorized')

  const controller = new AbortController()
  const abort = () => controller.abort()
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) controller.abort()

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    })

    if (!response.ok) {
      let serverCode: string | null = null
      try {
        serverCode = extractKnownErrorCodeFromBody(await response.json())
      } catch {
        serverCode = null
      }
      throw new ChangePasswordError(statusToCode(response.status), serverCode)
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new ChangePasswordError('invalidResponse')
    }
    if (!isRecord(payload) || payload.isSuccess !== true) {
      throw new ChangePasswordError('invalidResponse')
    }
    return payload.data
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
    if (error instanceof ChangePasswordError) throw error
    throw new ChangePasswordError(timedOut ? 'timeout' : 'network')
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

export async function requestPasswordChangeToken(
  accessToken: string,
  signal?: AbortSignal,
): Promise<PasswordChangeToken> {
  const data = await postAuthed('/api/v1/auth/change-password/token', accessToken, undefined, signal)
  if (!isRecord(data) || !nonEmptyString(data.token) || !nonEmptyString(data.expiresAtUtc)) {
    throw new ChangePasswordError('invalidResponse')
  }
  return { token: data.token, expiresAtUtc: data.expiresAtUtc }
}

export async function submitPasswordChange(
  accessToken: string,
  passwordChangeToken: string,
  input: ChangePasswordInput,
  signal?: AbortSignal,
): Promise<void> {
  validateChangePassword(input)
  if (!passwordChangeToken.trim()) throw new ChangePasswordError('validation')
  await postAuthed(
    '/api/v1/auth/change-password',
    accessToken,
    {
      passwordChangeToken: passwordChangeToken.trim(),
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
      confirmPassword: input.confirmPassword,
      ...(input.currentRefreshToken ? { currentRefreshToken: input.currentRefreshToken } : {}),
    },
    signal,
  )
}

export async function changePasswordTwoStep(
  accessToken: string,
  input: ChangePasswordInput,
  signal?: AbortSignal,
): Promise<void> {
  validateChangePassword(input)
  const { token } = await requestPasswordChangeToken(accessToken, signal)
  await submitPasswordChange(accessToken, token, input, signal)
}
