import { describe, expect, it, vi } from 'vitest'
import type { Api } from '../api/Api'
import type { AdminOrderListItem } from '../api/types'
import { listScopedOrdersPage, loadAllScopedOrders } from './scopedOrders'

function makeOrder(orderId: string, branchId: string, createdAtUtc = '2026-12-06T10:00:00Z'): AdminOrderListItem {
  return {
    orderId,
    orderNumber: `ORD-${orderId}`,
    status: 6,
    fulfilmentType: 1,
    branchId,
    customerName: 'Customer',
    total: 50,
    vatAmount: 0,
    createdAtUtc,
    paymentMethod: 0,
    paymentStatus: 3,
    itemCount: 1,
  }
}

describe('scopedOrders', () => {
  it('queries only allowed branches and drops orders from inaccessible branches when All branches is selected', async () => {
    const listOrders = vi.fn(async (query?: { branchId?: string }) => {
      if (query?.branchId === 'b1') {
        return {
          items: [makeOrder('o1', 'b1', '2026-12-06T09:00:00Z'), makeOrder('leak', 'b3', '2026-12-06T12:00:00Z')],
          totalCount: 2,
          page: 1,
          pageSize: 100,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false,
        }
      }
      if (query?.branchId === 'b2') {
        return {
          items: [makeOrder('o2', 'b2', '2026-12-06T11:00:00Z')],
          totalCount: 1,
          page: 1,
          pageSize: 100,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false,
        }
      }
      throw new Error('Unexpected tenant-wide query')
    })

    const api = { listOrders } as unknown as Pick<Api, 'listOrders'>
    const page = await listScopedOrdersPage(api, { pageNumber: 1, pageSize: 100 }, null, ['b1', 'b2'])

    expect(listOrders).toHaveBeenCalledTimes(2)
    expect(page.items.map((o) => o.orderId)).toEqual(['o2', 'o1'])
    expect(page.totalCount).toBe(2)
  })

  it('loads all pages per allowed branch for statistics and filters out unauthorized branches', async () => {
    const listOrders = vi.fn(async (query?: { branchId?: string; pageNumber?: number }) => {
      if (query?.branchId === 'b1') {
        if (query.pageNumber === 1) {
          return {
            items: [makeOrder('o1', 'b1')],
            totalCount: 2,
            page: 1,
            pageSize: 100,
            totalPages: 2,
            hasPreviousPage: false,
            hasNextPage: true,
          }
        }
        return {
          items: [makeOrder('o1b', 'b1'), makeOrder('leak', 'b3')],
          totalCount: 2,
          page: 2,
          pageSize: 100,
          totalPages: 2,
          hasPreviousPage: true,
          hasNextPage: false,
        }
      }
      return {
        items: [makeOrder('o2', 'b2')],
        totalCount: 1,
        page: 1,
        pageSize: 100,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      }
    })

    const api = { listOrders } as unknown as Pick<Api, 'listOrders'>
    const all = await loadAllScopedOrders(api, { pageSize: 100 }, { branchId: null, allowedBranchIds: ['b1', 'b2'] })

    expect(all.map((o) => o.orderId)).toEqual(['o1', 'o1b', 'o2'])
  })

  it('uses an unfiltered single request when allowedBranchIds is null (tenant-wide Owner)', async () => {
    const listOrders = vi.fn(async () => ({
      items: [makeOrder('o1', 'b1'), makeOrder('o3', 'b3')],
      totalCount: 2,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    }))
    const api = { listOrders } as unknown as Pick<Api, 'listOrders'>
    const page = await listScopedOrdersPage(api, { pageNumber: 1, pageSize: 100 }, null, null)

    expect(listOrders).toHaveBeenCalledTimes(1)
    expect(page.items.map((o) => o.orderId)).toEqual(['o1', 'o3'])
  })
})
