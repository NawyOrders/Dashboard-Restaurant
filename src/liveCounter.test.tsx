import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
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

function order(id: string, status: number, customer: string): AdminOrderListItem {
  return {
    orderId: id,
    orderNumber: id.toUpperCase(),
    status,
    fulfilmentType: 0,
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

function api(items: AdminOrderListItem[], overrides: Partial<Api> = {}): Api {
  return {
    listOrders: vi.fn(async () => paged(items)),
    getOrderDetails: vi.fn(async () => ({ status: 4 }) as never),
    transitionOrderStatus: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as Api
}

function counter(): HTMLElement {
  const tab = screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabLive) })
  const numbers = within(tab).getAllByText(/^\d+$/)
  return numbers[numbers.length - 1]
}

describe('the live orders counter', () => {
  it('counts the four columns and nothing else, so an unknown status is not counted', async () => {
    const rows = [
      order('o1', 0, 'Omar'),
      order('o2', 0, 'Mona'),
      order('o3', 4, 'Ali'),
      // A code this build does not know: it stays in the data but has no column.
      order('o9', 9, 'Ghost'),
    ]
    render(<OrdersPage t={t} lang="ar" api={api(rows)} permissions={PERMS} onToast={vi.fn()} />)

    await screen.findByRole('region', { name: t.liveOrders.columns.ready })
    await waitFor(() => expect(counter()).toHaveTextContent('3'))
    expect(counter()).not.toHaveTextContent('4')

    // The columns themselves agree with the counter.
    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    expect(within(newColumn).getByText('Omar')).toBeInTheDocument()
    expect(within(newColumn).getByText('Mona')).toBeInTheDocument()
  })

  it('drops as soon as an order leaves the board', async () => {
    const rows = [order('o1', 4, 'Omar')]
    render(
      <OrdersPage
        t={t}
        lang="ar"
        api={api(rows)}
        permissions={PERMS}
        onToast={vi.fn()}
        onOrdersChanged={vi.fn()}
      />,
    )

    const readyColumn = await screen.findByRole('region', { name: t.liveOrders.columns.ready })
    await waitFor(() => expect(counter()).toHaveTextContent('1'))

    const user = userEvent.setup()
    const card = (await within(readyColumn).findByText('Omar')).closest('article')!
    await user.click(within(card).getByRole('button', { name: t.liveOrders.deliver }))

    // Handed to the driver: still on the board, still one.
    await screen.findByRole('region', { name: t.liveOrders.columns.outForDelivery })
    expect(counter()).toHaveTextContent('1')

    const courierColumn = screen.getByRole('region', { name: t.liveOrders.columns.outForDelivery })
    const movedCard = (await within(courierColumn).findByText('Omar')).closest('article')!
    await user.click(within(movedCard).getByRole('button', { name: t.liveOrders.customerReceived }))

    // Received: it leaves the board, so the counter follows it down.
    await waitFor(() => expect(counter()).toHaveTextContent('0'))
  })
})
