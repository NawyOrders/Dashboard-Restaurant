import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
import { ApiError } from './api/types'
import type { AdminOrderListItem, PagedResult } from './api/types'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import OrdersPage from './pages/OrdersPage'

const t = translations.ar
const BASE = [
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

function server(seed: AdminOrderListItem[], cancelImpl?: () => Promise<void>) {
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
      if (cancelImpl) return cancelImpl()
      const target = items.find((item) => item.orderId === id)
      if (target) target.status = 7
    }),
  } as unknown as Api
  return { api, items }
}

describe('the cancel action', () => {
  it('is offered only to a holder of orders.cancel', async () => {
    const { api } = server([order('o1', 1, 'Accepted Guy')])
    render(<OrdersPage t={t} lang="ar" api={api} permissions={BASE} onToast={vi.fn()} />)
    await screen.findByRole('region', { name: t.liveOrders.columns.preparing })
    expect(screen.queryByRole('button', { name: t.liveOrders.cancelOrder })).toBeNull()
  })

  it('is not offered on an order that has left with the driver', async () => {
    // The endpoint cancels 1, 3 and 4 only; out for delivery (5) is refused, so
    // the button must not be there to open a dialog that can only fail.
    const { api } = server([order('o1', 5, 'On The Way')])
    render(<OrdersPage t={t} lang="ar" api={api} permissions={[...BASE, PERMISSIONS.ordersCancel]} onToast={vi.fn()} />)
    const column = await screen.findByRole('region', { name: t.liveOrders.columns.outForDelivery })
    expect(within(column).getByText('On The Way')).toBeInTheDocument()
    expect(within(column).queryByRole('button', { name: t.liveOrders.cancelOrder })).toBeNull()
  })

  it('asks for a reason from the fixed list and cancels the order', async () => {
    const { api } = server([order('o1', 1, 'Accepted Guy')])
    const user = userEvent.setup()
    const onToast = vi.fn()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={[...BASE, PERMISSIONS.ordersCancel]} onToast={onToast} />)

    await screen.findByRole('region', { name: t.liveOrders.columns.preparing })
    await user.click(screen.getByRole('button', { name: t.liveOrders.cancelOrder }))
    const dialog = await screen.findByRole('dialog')

    // The list is fixed and short: every reason is a choice, none needs typing.
    for (const label of Object.values(t.liveOrders.cancelReasons)) {
      expect(within(dialog).getByRole('radio', { name: label })).toBeInTheDocument()
    }
    // Nothing picked yet: the confirm refuses and says why.
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.cancelConfirm }))
    expect(await within(dialog).findByText(t.liveOrders.cancelReasonRequired)).toBeInTheDocument()
    expect(api.cancelOrder).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('radio', { name: t.liveOrders.cancelReasons.outOfStock }))
    await user.type(within(dialog).getByLabelText(t.liveOrders.cancelNoteLabel), 'only two left')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.cancelConfirm }))

    await waitFor(() => expect(api.cancelOrder).toHaveBeenCalledWith('o1', 'الأصناف خلصت — only two left'))
    await waitFor(() => expect(screen.queryByText('Accepted Guy')).not.toBeInTheDocument())
    expect(onToast).toHaveBeenCalledWith(t.liveOrders.cancelDone)
  })

  it('keeps the dialog open and says why when the server refuses', async () => {
    const { api } = server([order('o1', 1, 'Accepted Guy')], async () => {
      throw new ApiError('validation')
    })
    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={[...BASE, PERMISSIONS.ordersCancel]} onToast={vi.fn()} />)

    await screen.findByRole('region', { name: t.liveOrders.columns.preparing })
    await user.click(screen.getByRole('button', { name: t.liveOrders.cancelOrder }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: t.liveOrders.cancelReasons.tooBusy }))
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.cancelConfirm }))

    expect(await within(dialog).findByText(t.liveOrders.cancelNoLongerAllowed)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
