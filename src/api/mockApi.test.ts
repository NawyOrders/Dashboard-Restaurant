import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from './mockApi'

describe('mock API adapter', () => {
  it('returns seeded orders with pagination metadata', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const page = await api.listOrders()
    expect(page.totalCount).toBe(10)
    expect(page.items).toHaveLength(10)
    expect(page).toMatchObject({ page: 1, pageSize: 20, totalPages: 1, hasPreviousPage: false, hasNextPage: false })
  })

  it('filters by status and paginates', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const done = await api.listOrders({ status: 5 })
    expect(done.items.length).toBeGreaterThan(0)
    expect(done.items.every((item) => item.status === 5)).toBe(true)

    const paged = await api.listOrders({ pageSize: 3, pageNumber: 2 })
    expect(paged.items).toHaveLength(3)
    expect(paged).toMatchObject({ page: 2, pageSize: 3, totalCount: 10, totalPages: 4, hasPreviousPage: true, hasNextPage: true })
  })

  it('updates an order status and reports unknown ids', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const target = (await api.listOrders({ status: 6 })).items[0]
    await api.transitionOrderStatus(target.orderId, 2)
    const preparing = await api.listOrders({ status: 2 })
    expect(preparing.items.some((item) => item.orderId === target.orderId)).toBe(true)

    await expect(api.transitionOrderStatus('missing', 2)).rejects.toMatchObject({ code: 'notFound' })
    await expect(api.transitionOrderStatus('', 2)).rejects.toMatchObject({ code: 'validation' })
  })

  it('supports conditional branding requests', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const first = await api.getBranding()
    expect(first.notModified).toBe(false)
    if (first.notModified) return
    const again = await api.getBranding(first.etag ?? undefined)
    expect(again).toEqual({ notModified: true, etag: first.etag })
  })

  it('simulates a failing backend when enabled', async () => {
    const api = createMockApi({ latencyMs: 0, fail: true })
    await expect(api.listOrders()).rejects.toMatchObject({ code: 'service' })
    await expect(api.getBranding()).rejects.toMatchObject({ code: 'service' })
  })

  it('applies simulated latency', async () => {
    vi.useFakeTimers()
    const api = createMockApi({ latencyMs: 500 })
    let settled = false
    const pending = api.listOrders().then((value) => {
      settled = true
      return value
    })
    await vi.advanceTimersByTimeAsync(499)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await pending
    expect(settled).toBe(true)
  })

  it('cancels an accepted, preparing or ready order and refuses a terminal one', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const page = await api.listOrders()
    const accepted = page.items.find((item) => item.status === 1)
    const received = page.items.find((item) => item.status === 6)
    expect(accepted).toBeTruthy()
    expect(received).toBeTruthy()
    if (!accepted || !received) return

    await api.cancelOrder(accepted.orderId, 'Customer changed their mind')
    const after = await api.listOrders()
    expect(after.items.find((item) => item.orderId === accepted.orderId)?.status).toBe(7)

    await expect(api.cancelOrder(received.orderId, null)).rejects.toMatchObject({ code: 'validation' })
    await expect(api.cancelOrder('00000000-0000-4000-8000-0000000000ff', null)).rejects.toMatchObject({ code: 'notFound' })
  })
})
