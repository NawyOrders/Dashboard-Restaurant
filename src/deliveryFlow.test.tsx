import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, type Api } from './api'
import type { AdminOrderListItem, PagedResult } from './api/types'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import OrdersPage from './pages/OrdersPage'

const t = translations.ar
const PERMS = [
  PERMISSIONS.ordersView,
  PERMISSIONS.ordersReceive,
  PERMISSIONS.ordersAccept,
  PERMISSIONS.ordersReject,
  PERMISSIONS.ordersStatusUpdate,
]

function readyOrder(): AdminOrderListItem {
  return {
    orderId: 'order-1',
    orderNumber: 'ORD-1',
    status: 4, // Ready
    fulfilmentType: 0, // delivery
    branchId: 'b1',
    customerName: 'Omar',
    total: 120,
    vatAmount: 14,
    createdAtUtc: new Date().toISOString(),
    paymentMethod: 0,
    paymentStatus: 3,
    itemCount: 2,
  }
}

function paged(items: AdminOrderListItem[]): PagedResult<AdminOrderListItem> {
  return { items, totalCount: items.length, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false }
}

function boardApi(overrides: Partial<Api> = {}): Api {
  return {
    listOrders: vi.fn(async () => paged([readyOrder()])),
    getOrderDetails: vi.fn(async () => {
      throw new Error('no details')
    }),
    transitionOrderStatus: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as Api
}

describe('delivery flow: ready -> delivered to courier -> customer received', () => {
  it('sends OutForDelivery (5) and then Closed (8), and moves the order between columns', async () => {
    const api = boardApi()
    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)

    const readyColumn = await screen.findByRole('region', { name: t.liveOrders.columns.ready })
    const card = (await within(readyColumn).findByText('Omar')).closest('article')!
    await user.click(within(card).getByRole('button', { name: t.liveOrders.deliver }))

    await waitFor(() => expect(api.transitionOrderStatus).toHaveBeenCalledWith('order-1', 5))

    // It leaves Ready and shows up under "delivered to driver".
    const courierColumn = await screen.findByRole('region', { name: t.liveOrders.columns.outForDelivery })
    const movedCard = (await within(courierColumn).findByText('Omar')).closest('article')!
    expect(within(readyColumn).queryByText('Omar')).not.toBeInTheDocument()

    await user.click(within(movedCard).getByRole('button', { name: t.liveOrders.customerReceived }))

    // The customer receiving a delivery order is Closed (8), not Completed (6).
    await waitFor(() => expect(api.transitionOrderStatus).toHaveBeenCalledWith('order-1', 8))
    const receivedColumn = await screen.findByRole('region', { name: t.liveOrders.columns.deliveredToCustomer })
    expect(await within(receivedColumn).findByText('Omar')).toBeInTheDocument()
  })

  it('shows what the server said when it rejects the transition', async () => {
    const api = boardApi({
      transitionOrderStatus: vi.fn(async () => {
        throw new ApiError('conflict')
      }),
    })
    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)

    const readyColumn = await screen.findByRole('region', { name: t.liveOrders.columns.ready })
    const card = (await within(readyColumn).findByText('Omar')).closest('article')!
    await user.click(within(card).getByRole('button', { name: t.liveOrders.deliver }))

    expect(await screen.findByText(t.liveOrders.transitionConflict)).toBeInTheDocument()
    expect(screen.queryByText(t.liveOrders.transitionError)).not.toBeInTheDocument()
  })
})
