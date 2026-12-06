import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi } from './httpApi'
import { createMockApi } from './mockApi'
import type { InviteStaffInput } from './staff'

const fetchMock = vi.fn<typeof fetch>()
const http = () =>
  createHttpApi({ baseUrl: 'https://api.test/', getAccessToken: () => 'token', fetchImpl: fetchMock, timeoutMs: 1_000 })

function respond(data: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: status, isSuccess: status < 300, data, errors: null }), { status }))
}

const STAFF = '0193a8d0-0000-7000-8000-000000000002'
const INVITATION = '0193a8d0-0000-7000-8000-000000000099'
const ROLE = '3510a7ae-3b17-4bd1-9f0e-4534f2e52c77'
const BRANCH = '0193a8b0-0000-7000-8000-000000000010'

const row = {
  id: STAFF,
  fullName: 'Sara Nabil',
  email: 'sara@demo-restaurant.com',
  phone: '+201112223334',
  roleId: ROLE,
  role: 'BranchManager',
  branchIds: [BRANCH],
  isActive: true,
  status: 'Active',
  lastLoginAt: '2026-11-25T09:10:00Z',
}

const invitationRow = {
  id: INVITATION,
  fullName: 'Omar Tarek',
  email: 'omar@demo-restaurant.com',
  phone: '+201223344556',
  roleId: ROLE,
  roleName: 'BranchManager',
  branchIds: [BRANCH],
  status: 'Pending',
  expiresAtUtc: '2026-12-08T20:00:00Z',
  invitedAtUtc: '2026-12-05T20:00:00Z',
  lastSentAtUtc: '2026-12-05T20:00:00Z',
  acceptedAtUtc: null,
  cancelledAtUtc: null,
}

const invite: InviteStaffInput = {
  fullName: 'Omar Tarek',
  email: 'omar@demo-restaurant.com',
  phone: '+201223344556',
  roleId: ROLE,
  branchIds: [BRANCH],
}

beforeEach(() => fetchMock.mockReset())

describe('staff HTTP adapter', () => {
  it('lists with filters on /api/v1/staff (no /admin)', async () => {
    respond({ items: [row], totalCount: 1, page: 1, pageSize: 20, totalPages: 1, hasPreviousPage: false, hasNextPage: false })
    const result = await http().listStaff({ branchId: BRANCH, role: 'BranchManager', search: ' sara ', status: 'Active', pageNumber: 1, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/api/v1/staff')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      branchId: BRANCH,
      role: 'BranchManager',
      search: 'sara',
      status: 'Active',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items[0]).toMatchObject({ fullName: 'Sara Nabil', status: 'Active', branchIds: [BRANCH] })
  })

  it('rejects bad filters and unknown statuses in responses', async () => {
    await expect(http().listStaff({ branchId: 'x' })).rejects.toMatchObject({ code: 'validation' })
    await expect(http().listStaff({ status: 'PendingInvitation' as never })).rejects.toMatchObject({ code: 'validation' })
    await expect(http().listStaff({ pageNumber: 0 })).rejects.toMatchObject({ code: 'validation' })
    respond({ items: [{ ...row, status: 'Weird' }] })
    await expect(http().listStaff()).rejects.toMatchObject({ code: 'invalidResponse' })
  })

  it('maps 403 for non-owners', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }))
    await expect(http().listStaff()).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('lists invitations on /api/v1/staff/invitations with filters', async () => {
    respond({ items: [invitationRow], totalCount: 1, page: 1, pageSize: 20, totalPages: 1, hasPreviousPage: false, hasNextPage: false })
    const result = await http().listStaffInvitations({ status: 'Pending', branchId: BRANCH, roleId: ROLE, search: ' omar ', pageNumber: 1, pageSize: 20 })
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/api/v1/staff/invitations')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: 'Pending',
      branchId: BRANCH,
      roleId: ROLE,
      search: 'omar',
      pageNumber: '1',
      pageSize: '20',
    })
    expect(result.items[0]).toMatchObject({ id: INVITATION, status: 'Pending', roleName: 'BranchManager' })
  })

  it('invites with POST /api/v1/staff/invitations and returns StaffInvitation', async () => {
    respond(invitationRow, 201)
    const created = await http().inviteStaff(invite)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://api.test/api/v1/staff/invitations')
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(init?.body as string)).toEqual(invite)
    expect(created.status).toBe('Pending')
    expect(created.roleName).toBe('BranchManager')
  })

  it.each([
    ['short name', { fullName: 'O' }],
    ['long name', { fullName: 'x'.repeat(201) }],
    ['bad email', { email: 'nope' }],
    ['long email', { email: `${'a'.repeat(252)}@x.co` }],
    ['bad phone', { phone: 'abc' }],
    ['bad role id', { roleId: 'owner' }],
    ['no branches', { branchIds: [] }],
    ['duplicate branches', { branchIds: [BRANCH, BRANCH] }],
    ['bad branch id', { branchIds: ['x'] }],
  ])('rejects invite: %s', async (_name, patch) => {
    await expect(http().inviteStaff({ ...invite, ...patch })).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts an invite without a phone', async () => {
    respond({ ...invitationRow, phone: null }, 201)
    await http().inviteStaff({ ...invite, phone: null })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('maps 409 conflicts and 404s', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 409 }))
    await expect(http().inviteStaff(invite)).rejects.toMatchObject({ code: 'conflict' })
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }))
    await expect(http().inviteStaff(invite)).rejects.toMatchObject({ code: 'notFound' })
  })

  it('resends an invitation with POST /api/v1/staff/invitations/{id}/resend', async () => {
    respond(null)
    await http().resendStaffInvitation(INVITATION)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/invitations/${INVITATION}/resend`)
    expect(init).toMatchObject({ method: 'POST' })
  })

  it('cancels an invitation with POST /api/v1/staff/invitations/{id}/cancel', async () => {
    respond(null)
    await http().cancelStaffInvitation(INVITATION)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/invitations/${INVITATION}/cancel`)
    expect(init).toMatchObject({ method: 'POST' })
  })

  it('edits staff atomically with PATCH /api/v1/staff/{id}', async () => {
    respond(null)
    await http().updateStaff(STAFF, { fullName: 'Sara Updated', phone: '+201099999999', roleId: ROLE, branchIds: [BRANCH] })
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/${STAFF}`)
    expect(init).toMatchObject({ method: 'PATCH' })
    expect(JSON.parse(init?.body as string)).toEqual({
      fullName: 'Sara Updated',
      phone: '+201099999999',
      roleId: ROLE,
      branchIds: [BRANCH],
    })
  })

  it('changes the role with PUT { roleId }', async () => {
    respond(null)
    await http().changeStaffRole(STAFF, ROLE)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/${STAFF}/role`)
    expect(init).toMatchObject({ method: 'PUT' })
    expect(JSON.parse(init?.body as string)).toEqual({ roleId: ROLE })
    await expect(http().changeStaffRole(STAFF, 'bad')).rejects.toMatchObject({ code: 'validation' })
  })

  it('updates branches with PUT { branchIds }', async () => {
    respond(null)
    await http().updateStaffBranches(STAFF, [BRANCH])
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/${STAFF}/branches`)
    expect(init).toMatchObject({ method: 'PUT' })
    expect(JSON.parse(init?.body as string)).toEqual({ branchIds: [BRANCH] })
    await expect(http().updateStaffBranches(STAFF, [])).rejects.toMatchObject({ code: 'validation' })
    await expect(http().updateStaffBranches('nope', [BRANCH])).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('deactivates and reactivates staff with POST', async () => {
    respond(null)
    await http().deactivateStaff(STAFF)
    expect(String(fetchMock.mock.calls[0][0])).toBe(`https://api.test/api/v1/staff/${STAFF}/deactivate`)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' })

    respond(null)
    await http().reactivateStaff(STAFF)
    expect(String(fetchMock.mock.calls[1][0])).toBe(`https://api.test/api/v1/staff/${STAFF}/reactivate`)
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' })

    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 409 }))
    await expect(http().deactivateStaff(STAFF)).rejects.toMatchObject({ code: 'conflict' })
    await expect(http().deactivateStaff('nope')).rejects.toMatchObject({ code: 'validation' })
  })

  it('deletes with DELETE and maps the owner/self 409', async () => {
    respond(null)
    await http().deleteStaff(STAFF)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/staff/${STAFF}`)
    expect(init).toMatchObject({ method: 'DELETE' })
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 409 }))
    await expect(http().deleteStaff(STAFF)).rejects.toMatchObject({ code: 'conflict' })
    await expect(http().deleteStaff('nope')).rejects.toMatchObject({ code: 'validation' })
  })
})

describe('staff mock', () => {
  it('invites, lists invitations, resends, and cancels', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const nonOwnerRole = (await api.listRoles()).find((role) => role.kind !== 'Owner')!
    const branch = (await api.listBranches()).items[0]
    const validInvite: InviteStaffInput = { ...invite, roleId: nonOwnerRole.id, branchIds: [branch.id] }
    const created = await api.inviteStaff(validInvite)
    expect(created.status).toBe('Pending')
    await expect(api.inviteStaff(validInvite)).rejects.toMatchObject({ code: 'conflict' })
    expect((await api.listStaffInvitations({ status: 'Pending' })).totalCount).toBe(1)
    expect((await api.listStaffInvitations({ search: 'omar' })).totalCount).toBe(1)
    await api.resendStaffInvitation(created.id)
    await api.cancelStaffInvitation(created.id)
    expect((await api.listStaffInvitations({ status: 'Cancelled' })).totalCount).toBe(1)
    await expect(api.cancelStaffInvitation(created.id)).rejects.toMatchObject({ code: 'conflict' })
  })

  it('refuses to delete the owner or assign the owner role', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const [owner] = (await api.listStaff()).items
    await expect(api.deleteStaff(owner.id)).rejects.toMatchObject({ code: 'conflict' })
    await expect(api.inviteStaff({ ...invite, roleId: owner.roleId! })).rejects.toMatchObject({ code: 'conflict' })
  })

  it('edits, updates branches, deactivates, reactivates, and deletes staff', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const [owner, member] = (await api.listStaff()).items
    const branchIds = [member.branchIds[0]]
    await api.updateStaff(member.id, {
      fullName: 'Nour Updated',
      phone: '+201099999999',
      roleId: member.roleId!,
      branchIds,
    })
    expect((await api.listStaff({ search: 'Nour Updated' })).items[0].fullName).toBe('Nour Updated')

    await api.updateStaffBranches(member.id, branchIds)
    expect((await api.listStaff()).items.find((user) => user.id === member.id)?.branchIds).toEqual(branchIds)
    await expect(api.updateStaffBranches(member.id, [])).rejects.toMatchObject({ code: 'validation' })
    await expect(api.updateStaffBranches(owner.id, branchIds)).rejects.toMatchObject({ code: 'conflict' })

    await api.deactivateStaff(member.id)
    expect((await api.listStaff()).items.find((user) => user.id === member.id)?.status).toBe('Inactive')
    await expect(api.deactivateStaff(member.id)).rejects.toMatchObject({ code: 'conflict' })
    await expect(api.deactivateStaff(owner.id)).rejects.toMatchObject({ code: 'conflict' })

    await api.reactivateStaff(member.id)
    expect((await api.listStaff()).items.find((user) => user.id === member.id)?.status).toBe('Active')
    await expect(api.reactivateStaff(member.id)).rejects.toMatchObject({ code: 'conflict' })

    await api.deleteStaff(member.id)
    await expect(api.deleteStaff(member.id)).rejects.toMatchObject({ code: 'notFound' })
  })
})
