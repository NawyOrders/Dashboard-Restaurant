import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createMockApi } from './api/mockApi'
import { ApiError, type AdminOrderListItem } from './api/types'
import type { Api } from './api'
import { useLiveOrders, useOrders } from './useOrders'

describe('useOrders', () => {
  it('stays ready and empty without an api', () => {
    const { result } = renderHook(() => useOrders(null, 'en'))
    expect(result.current.state).toBe('ready')
    expect(result.current.rows).toEqual([])
  })

  it('loads and maps orders through the api', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const { result } = renderHook(() => useOrders(api, 'en'))

    expect(result.current.state).toBe('loading')

    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.rows.length).toBeGreaterThan(0)
    expect(result.current.rows[0].id.startsWith('#')).toBe(true)
    expect(result.current.rows[0].total).toContain('EGP')
  })

  it('exposes an error state when the api fails', async () => {
    const api = createMockApi({ latencyMs: 0, fail: true })
    const { result } = renderHook(() => useOrders(api, 'en'))

    await waitFor(() => expect(result.current.state).toBe('error'))
    expect(result.current.rows).toEqual([])
  })

  it('reloads orders when retry is requested', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const { result } = renderHook(() => useOrders(api, 'en'))

    await waitFor(() => expect(result.current.state).toBe('ready'))

    act(() => result.current.reload())
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.rows.length).toBeGreaterThan(0)
  })
})

describe('the board survives a refused filter', () => {
  const item: AdminOrderListItem = {
    orderId: '11111111-1111-4111-8111-111111111111',
    orderNumber: 'ORD-1',
    status: 0,
    fulfilmentType: 1,
    branchId: 'b1',
    customerName: 'Mona',
    total: 100,
    vatAmount: 14,
    createdAtUtc: new Date().toISOString(),
    paymentMethod: 0,
    paymentStatus: 3,
    itemCount: 2,
  }

  it('asks again without the statuses filter instead of blanking every column', async () => {
    const listOrders = async (query: { statuses?: string } = {}) => {
      if (query.statuses) throw new ApiError('validation')
      return { items: [item], totalCount: 1, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false }
    }
    const { result } = renderHook(() => useLiveOrders({ listOrders } as unknown as Api, 'en'))

    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.orders).toHaveLength(1)
    expect(result.current.error).toBeNull()
  })
})
