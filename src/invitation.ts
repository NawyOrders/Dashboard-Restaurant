import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './auth'
import { extractKnownErrorCodeFromBody } from './errorMessages'
import { isStrongPassword } from './setPassword'

export type InvitationErrorCode =
  | 'validation'
  | 'conflict'
  | 'rateLimited'
  | 'notFound'
  | 'network'
  | 'timeout'
  | 'service'
  | 'invalidResponse'
  | 'configuration'

export class InvitationError extends Error {
  constructor(
    public readonly code: InvitationErrorCode,
    public readonly serverCode: string | null = null,
  ) {
    super(code)
    this.name = 'InvitationError'
  }
}

export type VerifiedInvitation = {
  fullName: string
  email: string
  roleName: string
  expiresAtUtc: string
}

export type AcceptInvitationInput = {
  token: string
  newPassword: string
  confirmPassword: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function statusToCode(status: number): InvitationErrorCode {
  if (status === 400 || status === 422) return 'validation'
  if (status === 404) return 'notFound'
  if (status === 409) return 'conflict'
  if (status === 429) return 'rateLimited'
  return 'service'
}

export function validateAcceptInvitation(input: AcceptInvitationInput): void {
  if (!input.token.trim()) throw new InvitationError('validation')
  if (!isStrongPassword(input.newPassword)) throw new InvitationError('validation')
  if (input.newPassword !== input.confirmPassword) throw new InvitationError('validation')
}

async function invitationFetch(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!API_BASE_URL) throw new InvitationError('configuration')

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
    const response = await fetch(url, {
      ...init,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })

    if (!response.ok) {
      let serverCode: string | null = null
      try {
        serverCode = extractKnownErrorCodeFromBody(await response.json())
      } catch {
        serverCode = null
      }
      throw new InvitationError(statusToCode(response.status), serverCode)
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new InvitationError('invalidResponse')
    }
    if (!isRecord(body) || body.isSuccess !== true) {
      throw new InvitationError('invalidResponse')
    }
    return body.data
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
    if (error instanceof InvitationError) throw error
    throw new InvitationError(timedOut ? 'timeout' : 'network')
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

export async function verifyInvitation(token: string, signal?: AbortSignal): Promise<VerifiedInvitation> {
  const trimmed = token.trim()
  if (!trimmed) throw new InvitationError('validation', 'StaffInvitation.InvalidToken')
  const url = `${API_BASE_URL}/api/v1/auth/invitations/verify?token=${encodeURIComponent(trimmed)}`
  const data = await invitationFetch(
    url,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    signal,
  )
  if (
    !isRecord(data) ||
    !nonEmptyString(data.fullName) ||
    !nonEmptyString(data.email) ||
    !nonEmptyString(data.roleName) ||
    !nonEmptyString(data.expiresAtUtc)
  ) {
    throw new InvitationError('invalidResponse')
  }
  return {
    fullName: data.fullName,
    email: data.email,
    roleName: data.roleName,
    expiresAtUtc: data.expiresAtUtc,
  }
}

export async function acceptInvitation(input: AcceptInvitationInput, signal?: AbortSignal): Promise<void> {
  validateAcceptInvitation(input)
  await invitationFetch(
    `${API_BASE_URL}/api/v1/auth/invitations/accept`,
    {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: input.token.trim(),
        newPassword: input.newPassword,
        confirmPassword: input.confirmPassword,
      }),
    },
    signal,
  )
}
