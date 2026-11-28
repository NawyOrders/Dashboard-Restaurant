import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi } from './httpApi'
import { createMockApi } from './mockApi'
import type { CreateCouponInput } from './coupons'

const fetchMock = vi.fn<typeof fetch>()
const http = () =>
  createHttpApi({ baseUrl: 'https://api.test/', getAccessToken: () => 'token', fetchImpl: fetchMock, timeoutMs: 1_000 })

function respond(data: unknown, status = 200) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: status, isSuccess: status < 300, data, errors: null }), { status }))
}

const ID = '0193a8c1-0000-7000-8000-000000000001'
const row = {
  id: ID,
  code: 'TEST20',
  titleAr: 'خصم',
  titleEn: 'Discount',
  discountType: 'Percentage',
  discountValue: 20,
  maxDiscountAmount: 50,
  minOrderSubTotal: null,
  startsAtUtc: '2026-11-28T11:00:00Z',
  endsAtUtc: '2027-11-28T11:00:00Z',
  maxTotalUses: null,
  maxUsesPerCustomer: null,
  currentUses: 3,
  totalDiscountGrantedEgp: 75,
  firstOrderOnly: false,
  isActive: true,
  status: 'Active',
  createdAtUtc: '2026-11-28T11:00:00Z',
  modifiedAtUtc: null,
}

const input: CreateCouponInput = {
  code: 'TEST20',
  titleAr: 'خصم',
  titleEn: 'Discount',
  discountType: 'Percentage',
  discountValue: 20,
  maxDiscountAmount: 50,
  minOrderSubTotal: null,
  startsAtUtc: '2026-11-28T11:00:00Z',
  endsAtUtc: '2027-11-28T11:00:00Z',
  maxTotalUses: null,
  maxUsesPerCustomer: null,
  firstOrderOnly: false,
  isActive: true,
  notifyCustomers: false,
}

describe('coupons over HTTP', () => {
  beforeEach(() => fetchMock.mockReset())

  it('lists coupons with the status filter', async () => {
    respond({ items: [row], totalCount: 1, page: 1, pageSize: 20, totalPages: 1 })
    const page = await http().listCoupons({ status: 'Active', pageSize: 20 })
    expect(page.items[0]).toMatchObject({ code: 'TEST20', status: 'Active', currentUses: 3, maxDiscountAmount: 50 })
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('/api/v1/admin/coupons')
    expect(url).toContain('status=Active')
  })

  it('creates with POST and sends the body as typed', async () => {
    respond(row, 201)
    await http().createCoupon(input)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://api.test/api/v1/admin/coupons')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toMatchObject({ code: 'TEST20', discountValue: 20, notifyCustomers: false })
  })

  it('patches only the sent fields and deletes by id', async () => {
    respond({ ...row, isActive: false, status: 'Disabled' })
    const updated = await http().updateCoupon(ID, { isActive: false })
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(`https://api.test/api/v1/admin/coupons/${ID}`)
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(String(init?.body))).toEqual({ isActive: false })
    expect(updated.status).toBe('Disabled')

    respond(null)
    await http().deleteCoupon(ID)
    expect(fetchMock.mock.calls[1][1]?.method).toBe('DELETE')
  })

  it('refuses bad input before any request', async () => {
    const api = http()
    await expect(api.createCoupon({ ...input, code: 'no' })).rejects.toThrow()
    await expect(api.createCoupon({ ...input, discountValue: 150 })).rejects.toThrow()
    await expect(api.createCoupon({ ...input, endsAtUtc: input.startsAtUtc })).rejects.toThrow()
    await expect(api.updateCoupon('nope', { isActive: true })).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('coupons in the mock API', () => {
  it('creates, filters, toggles, rejects a duplicate code and deletes', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const created = await api.createCoupon(input)
    expect(created.status).toBe('Active')
    await expect(api.createCoupon({ ...input, code: 'test20' })).rejects.toMatchObject({ code: 'conflict' })

    const off = await api.updateCoupon(created.id, { isActive: false })
    expect(off.status).toBe('Disabled')
    expect((await api.listCoupons({ status: 'Active' })).items).toHaveLength(0)
    expect((await api.listCoupons({ status: 'Disabled' })).items).toHaveLength(1)

    const cleared = await api.updateCoupon(created.id, { clearMaxDiscountAmount: true })
    expect(cleared.maxDiscountAmount).toBeNull()

    await api.deleteCoupon(created.id)
    expect((await api.listCoupons()).items).toHaveLength(0)
  })
})
