import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi } from './api/httpApi'
import { HISTORY_STATUS_CODES } from './orders'
import { useHistoryOrders } from './useOrders'

// The history tab must ask the server for the terminal statuses directly. It
// used to build the filter and have it silently dropped by the transport, which
// left it depending on a rejected order happening to sit inside the first page.
const fetchMock = vi.fn<typeof fetch>()

const rejectedOrder = {
  orderId: '00000000-0000-4000-8000-0000000002aa',
  orderNumber: 'ORD-9',
  status: 2, // Rejected
  fulfilmentType: 0,
  branchId: '00000000-0000-4000-8000-0000000000bb',
  customerName: 'Mona',
  total: 90,
  vatAmount: 12,
  createdAtUtc: '2026-11-11T09:12:00Z',
  paymentMethod: 0,
  paymentStatus: 3,
}

function envelope(items: unknown[]) {
  return {
    statusCode: 200,
    isSuccess: true,
    data: {
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    },
  }
}

function api() {
  return createHttpApi({
    baseUrl: 'https://api.test/',
    getAccessToken: () => 'server-token',
    fetchImpl: fetchMock,
    timeoutMs: 1_000,
  })
}

beforeEach(() => {
  fetchMock.mockReset()
})

describe('history fetch', () => {
  it('asks the server for every terminal status, in one filtered request', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(envelope([rejectedOrder])), { status: 200 }))

    const historyApi = api()
    const { result } = renderHook(() => useHistoryOrders(historyApi, 'en'))
    await waitFor(() => expect(result.current.state).toBe('ready'))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    // The codes stay numeric in the app; the API takes its enum by name.
    expect(url.searchParams.get('statuses')).toBe(
      'Rejected,OutForDelivery,Completed,CancelledByRestaurant,Closed',
    )
    expect(HISTORY_STATUS_CODES).toEqual([2, 5, 6, 7, 8])
    expect(result.current.orders.map((order) => order.status)).toEqual(['rejected'])
  })
})
