import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
import type { AdminOrderListItem, PagedResult } from './api/types'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import OrdersPage from './pages/OrdersPage'

// The question this file answers: when an order leaves the board as cancelled,
// do the column counts and the history list still tell the same story?
const t = translations.ar
const PERMS = [
  PERMISSIONS.ordersView,
  PERMISSIONS.ordersReceive,
  PERMISSIONS.ordersAccept,
  PERMISSIONS.ordersReject,
  PERMISSIONS.ordersStatusUpdate,
  PERMISSIONS.ordersCancel,
]

function order(id: string, status: number, customer: string): AdminOrderListItem {
  return {
    orderId: id,
    orderNumber: id.toUpperCase(),
    status,
    fulfilmentType: 1,
    branchId: 'b1',
    customerName: customer,
    total: 100,
    vatAmount: 12,
    createdAtUtc: new Date().toISOString(),
    paymentMethod: 0,
    paymentStatus: 3,
    itemCount: 1,
  }
}

function paged(items: AdminOrderListItem[]): PagedResult<AdminOrderListItem> {
  return { items, totalCount: items.length, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false }
}

// A small stateful server: cancelling really moves the order, so the refetch the
// board performs after a mutation sees the new status.
function server(seed: AdminOrderListItem[]) {
  const items = seed.map((item) => ({ ...item }))
  const api = {
    listOrders: vi.fn(async (query?: { statuses?: string }) => {
      const wanted = query?.statuses?.split(',').map(Number)
      const rows = wanted ? items.filter((item) => wanted.includes(item.status)) : items
      return paged(rows.map((item) => ({ ...item })))
    }),
    getOrderDetails: vi.fn(async () => ({ status: 1, customerName: null, contactPhone: null, items: [], payment: { paymentStatus: 3 } }) as never),
    transitionOrderStatus: vi.fn(async () => undefined),
    acceptOrder: vi.fn(async () => undefined),
    rejectOrder: vi.fn(async () => undefined),
    cancelOrder: vi.fn(async (id: string) => {
      const target = items.find((item) => item.orderId === id)
      if (!target) throw new Error('notFound')
      target.status = 7
    }),
  } as unknown as Api
  return { api, items }
}

function columnCount(name: string): number {
  const region = screen.getByRole('region', { name })
  return Number(within(region).getByText(/^\d+$/).textContent)
}

describe('cancelling an order', () => {
  it('drops the column count by one and puts the order in history as cancelled', async () => {
    const { api } = server([order('o1', 1, 'Accepted Guy'), order('o2', 1, 'Second Guy'), order('o3', 0, 'New Guy')])
    const user = userEvent.setup()
    const board = (refreshKey: number) => (
      <OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} refreshKey={refreshKey} />
    )
    const { rerender } = render(board(0))

    await screen.findByRole('region', { name: t.liveOrders.columns.preparing })
    await waitFor(() => expect(columnCount(t.liveOrders.columns.preparing)).toBe(2))
    expect(columnCount(t.liveOrders.columns.new)).toBe(1)

    await (api.cancelOrder as unknown as (id: string, reason: string | null) => Promise<void>)('o1', 'Out of stock')
    rerender(board(1))

    // The column that held it loses exactly one order; the others are untouched.
    await waitFor(() => expect(columnCount(t.liveOrders.columns.preparing)).toBe(1))
    expect(columnCount(t.liveOrders.columns.new)).toBe(1)
    expect(columnCount(t.liveOrders.columns.ready)).toBe(0)
    expect(screen.queryByText('Accepted Guy')).not.toBeInTheDocument()

    // And it is in history, cancelled, not gone from the product.
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const history = screen.getByRole('region', { name: t.liveOrders.tabHistory })
    expect(await within(history).findByText('Accepted Guy')).toBeInTheDocument()
    expect(within(history).getAllByText(t.liveOrders.columns.cancelled).length).toBeGreaterThan(0)
  })
})
