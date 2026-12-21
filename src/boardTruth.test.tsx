import { render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
import type { AdminOrderListItem, PagedResult } from './api/types'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import { BOARD_STATUS_CODES } from './orders'
import OrdersPage from './pages/OrdersPage'

const t = translations.ar
const PERMS = [
  PERMISSIONS.ordersView,
  PERMISSIONS.ordersReceive,
  PERMISSIONS.ordersAccept,
  PERMISSIONS.ordersReject,
  PERMISSIONS.ordersStatusUpdate,
]

function order(id: string, status: number, customer: string): AdminOrderListItem {
  return {
    orderId: id,
    orderNumber: id.toUpperCase(),
    status,
    fulfilmentType: 1, // pickup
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

function api(items: AdminOrderListItem[]): Api {
  return {
    listOrders: vi.fn(async () => paged(items)),
    getOrderDetails: vi.fn(async () => ({ status: 4 }) as never),
    transitionOrderStatus: vi.fn(async () => undefined),
  } as unknown as Api
}

describe('the board shows what it holds', () => {
  it('puts an accepted order (1) in the preparing column', async () => {
    render(<OrdersPage t={t} lang="ar" api={api([order('o1', 1, 'Accepted Guy')])} permissions={PERMS} onToast={vi.fn()} />)

    const preparing = await screen.findByRole('region', { name: t.liveOrders.columns.preparing })
    expect(within(preparing).getByText('Accepted Guy')).toBeInTheDocument()
  })

  it('asks the server only for statuses it has a column for', async () => {
    const listOrders = vi.fn(async () => paged([order('o1', 0, 'Omar')]))
    render(
      <OrdersPage
        t={t}
        lang="ar"
        api={{ ...api([]), listOrders } as unknown as Api}
        permissions={PERMS}
        onToast={vi.fn()}
      />,
    )

    await screen.findByRole('region', { name: t.liveOrders.columns.new })
    const boardQuery = vi
      .mocked(listOrders)
      .mock.calls.map((call) => (call as unknown[])[0] as { statuses?: string } | undefined)
      .find((query) => query?.statuses && query.statuses !== '2,5,6,7,8')
    expect(boardQuery?.statuses).toBe(BOARD_STATUS_CODES.join(','))
    // Completed pickup (6) has no column, so the board must not ask for it.
    expect(BOARD_STATUS_CODES).not.toContain(6)
  })

  it('counts the live tab from the four columns, so the two tabs read alike', async () => {
    render(
      <OrdersPage
        t={t}
        lang="ar"
        api={api([order('o1', 0, 'Omar'), order('o2', 0, 'Mona'), order('o3', 4, 'Ali')])}
        permissions={PERMS}
        onToast={vi.fn()}
      />,
    )

    const liveTab = screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabLive) })
    await waitFor(() => expect(within(liveTab).getByText('3')).toBeInTheDocument())

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const readyColumn = screen.getByRole('region', { name: t.liveOrders.columns.ready })
    expect(within(newColumn).getByText('2')).toBeInTheDocument()
    expect(within(readyColumn).getByText('1')).toBeInTheDocument()

    const tabCount = Number(within(liveTab).getByText(/^\d+$/).textContent)
    const columnTotal = [t.liveOrders.columns.new, t.liveOrders.columns.preparing, t.liveOrders.columns.ready, t.liveOrders.columns.outForDelivery]
      .map((name) => screen.getByRole('region', { name }))
      .map((region) => Number(within(region).getByText(/^\d+$/).textContent))
      .reduce((sum, value) => sum + value, 0)
    expect(tabCount).toBe(columnTotal)
  })
})
