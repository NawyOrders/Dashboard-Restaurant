import { ApiError, isRecord, stringOrNull } from './types'
import { isUuid } from './shared'

// Staff management & invitations (Staff Management PRs 1-3)
export type StaffStatus = 'Active' | 'Inactive'
export const STAFF_STATUSES: readonly StaffStatus[] = ['Active', 'Inactive']

export type InvitationStatus = 'Pending' | 'Expired' | 'Accepted' | 'Cancelled'
export const INVITATION_STATUSES: readonly InvitationStatus[] = ['Pending', 'Expired', 'Accepted', 'Cancelled']

export type StaffUser = {
  id: string
  fullName: string
  email: string
  phone: string | null
  roleId: string | null
  role: string
  branchIds: string[]
  isActive: boolean | null
  status: StaffStatus | null
  lastLoginAt: string | null
}

export type StaffInvitation = {
  id: string
  fullName: string
  email: string
  phone: string | null
  roleId: string
  roleName: string
  branchIds: string[]
  status: InvitationStatus
  expiresAtUtc: string
  invitedAtUtc: string
  lastSentAtUtc: string
  acceptedAtUtc: string | null
  cancelledAtUtc: string | null
}

export type ListStaffQuery = {
  branchId?: string
  role?: string
  search?: string
  status?: StaffStatus
  pageNumber?: number
  pageSize?: number
}

export type ListStaffInvitationsQuery = {
  status?: InvitationStatus
  branchId?: string
  roleId?: string
  search?: string
  pageNumber?: number
  pageSize?: number
}

export type InviteStaffInput = {
  fullName: string
  email: string
  phone?: string | null
  roleId: string
  branchIds: string[]
}

export type UpdateStaffInput = {
  fullName: string
  phone?: string | null
  roleId: string
  branchIds: string[]
}

export type UpdateStaffBranchesInput = { branchIds: string[] }

const PHONE = /^\+?[0-9\s\-()]{7,20}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parseStaffUser(value: unknown): StaffUser {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  const id = stringOrNull(value.id)
  const email = stringOrNull(value.email)
  if (!id || !email) throw new ApiError('invalidResponse')
  if (value.branchIds != null && !Array.isArray(value.branchIds)) throw new ApiError('invalidResponse')
  const status = value.status
  if (status != null && (typeof status !== 'string' || !(STAFF_STATUSES as readonly string[]).includes(status))) {
    throw new ApiError('invalidResponse')
  }
  return {
    id,
    fullName: stringOrNull(value.fullName) ?? '',
    email,
    phone: stringOrNull(value.phone),
    roleId: stringOrNull(value.roleId),
    role: stringOrNull(value.role) ?? '',
    branchIds: ((value.branchIds ?? []) as unknown[]).filter((item): item is string => typeof item === 'string'),
    isActive: typeof value.isActive === 'boolean' ? value.isActive : null,
    status: (status as StaffStatus | null | undefined) ?? null,
    lastLoginAt: stringOrNull(value.lastLoginAt),
  }
}

export function parseStaffInvitation(value: unknown): StaffInvitation {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  const id = stringOrNull(value.id)
  const email = stringOrNull(value.email)
  const roleId = stringOrNull(value.roleId)
  const status = value.status
  if (!id || !email || !roleId) throw new ApiError('invalidResponse')
  if (typeof status !== 'string' || !(INVITATION_STATUSES as readonly string[]).includes(status)) {
    throw new ApiError('invalidResponse')
  }
  if (value.branchIds != null && !Array.isArray(value.branchIds)) throw new ApiError('invalidResponse')
  return {
    id,
    fullName: stringOrNull(value.fullName) ?? '',
    email,
    phone: stringOrNull(value.phone),
    roleId,
    roleName: stringOrNull(value.roleName) ?? '',
    branchIds: ((value.branchIds ?? []) as unknown[]).filter((item): item is string => typeof item === 'string'),
    status: status as InvitationStatus,
    expiresAtUtc: stringOrNull(value.expiresAtUtc) ?? '',
    invitedAtUtc: stringOrNull(value.invitedAtUtc) ?? '',
    lastSentAtUtc: stringOrNull(value.lastSentAtUtc) ?? '',
    acceptedAtUtc: stringOrNull(value.acceptedAtUtc),
    cancelledAtUtc: stringOrNull(value.cancelledAtUtc),
  }
}

export function validateStaffListQuery(query: ListStaffQuery): void {
  if (query.branchId !== undefined && !isUuid(query.branchId)) throw new ApiError('validation')
  if (query.status !== undefined && !STAFF_STATUSES.includes(query.status)) throw new ApiError('validation')
  if (query.search !== undefined && query.search.length > 200) throw new ApiError('validation')
  if (query.pageNumber !== undefined && (!Number.isInteger(query.pageNumber) || query.pageNumber < 1)) {
    throw new ApiError('validation')
  }
  if (query.pageSize !== undefined && (!Number.isInteger(query.pageSize) || query.pageSize < 1)) {
    throw new ApiError('validation')
  }
}

export function validateStaffInvitationsQuery(query: ListStaffInvitationsQuery): void {
  if (query.status !== undefined && !INVITATION_STATUSES.includes(query.status)) throw new ApiError('validation')
  if (query.branchId !== undefined && !isUuid(query.branchId)) throw new ApiError('validation')
  if (query.roleId !== undefined && !isUuid(query.roleId)) throw new ApiError('validation')
  if (query.search !== undefined && query.search.length > 200) throw new ApiError('validation')
  if (query.pageNumber !== undefined && (!Number.isInteger(query.pageNumber) || query.pageNumber < 1)) {
    throw new ApiError('validation')
  }
  if (query.pageSize !== undefined && (!Number.isInteger(query.pageSize) || query.pageSize < 1)) {
    throw new ApiError('validation')
  }
}

function validateStaffProfileFields(
  fullName: string,
  phone: string | null | undefined,
  roleId: string,
  branchIds: string[],
): void {
  const name = fullName.trim()
  if (name.length < 2 || fullName.length > 200) throw new ApiError('validation')
  if (phone != null && phone !== '' && (phone.length > 50 || !PHONE.test(phone))) {
    throw new ApiError('validation')
  }
  if (!isUuid(roleId)) throw new ApiError('validation')
  if (branchIds.length < 1 || !branchIds.every(isUuid) || new Set(branchIds).size !== branchIds.length) {
    throw new ApiError('validation')
  }
}

export function validateInviteStaff(input: InviteStaffInput): void {
  validateStaffProfileFields(input.fullName, input.phone, input.roleId, input.branchIds)
  if (!EMAIL.test(input.email) || input.email.length > 256) throw new ApiError('validation')
}

export function validateUpdateStaff(input: UpdateStaffInput): void {
  validateStaffProfileFields(input.fullName, input.phone, input.roleId, input.branchIds)
}

// PUT /api/v1/staff/{id}/branches requires at least one branch and no duplicates
export function validateStaffBranches(input: UpdateStaffBranchesInput): void {
  if (!Array.isArray(input.branchIds) || input.branchIds.length < 1) throw new ApiError('validation')
  if (!input.branchIds.every(isUuid) || new Set(input.branchIds).size !== input.branchIds.length) {
    throw new ApiError('validation')
  }
}
