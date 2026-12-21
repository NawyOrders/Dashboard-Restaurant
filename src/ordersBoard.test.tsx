import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
import type { AdminOrderListItem, PagedResult } from './api/types'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import { mapLiveOrder } from './orders'
import OrdersPage from './pages/OrdersPage'

const t = translations.ar
const PERMS = [
  PERMISSIONS.ordersView,
  PERMISSIONS.ordersReceive,
  PERMISSIONS.ordersAccept,
  PERMISSIONS.ordersReject,
  PERMISSIONS.ordersStatusUpdate,
]

function order(over: Partial<AdminOrderListItem> = {}): AdminOrderListItem {
  return {
    orderId: over.orderId ?? 'o1',
    orderNumber: over.orderNumber ?? 'ORD-1',
    status: over.status ?? 0,
    fulfilmentType: 1,
    branchId: over.branchId ?? 'b1',
    customerName: over.customerName ?? 'Omar',
    total: 100,
    vatAmount: 14,
    createdAtUtc: new Date().toISOString(),
    paymentMethod: 0,
    paymentStatus: 3,
    itemCount: 1,
    ...over,
  }
}

function page(items: AdminOrderListItem[], over: Partial<PagedResult<AdminOrderListItem>> = {}): PagedResult<AdminOrderListItem> {
  return { items, totalCount: items.length, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false, ...over }
}

describe('the board never loses an order', () => {
  it('shows a new order that the server puts past the first page', async () => {
    const listOrders = vi.fn(async (query?: { pageNumber?: number }) => {
      if (query?.pageNumber === 1) {
        return page([order({ orderId: 'old', orderNumber: 'ORD-OLD', customerName: 'Earlier' })], {
          totalCount: 101,
          hasNextPage: true,
          totalPages: 2,
        })
      }
      return page([order({ orderId: 'omar', orderNumber: 'ORD-OMAR', customerName: 'Omar' })], { page: 2 })
    })
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)

    expect(await screen.findByText('Omar')).toBeInTheDocument()
    // It asked for the statuses the board shows - Closed is not one of them, it
    // lives in history - and it kept paging.
    expect(listOrders.mock.calls[0][0]).toMatchObject({ statuses: '0,1,3,4,5' })
    expect(listOrders.mock.calls.some((call) => call[0]?.pageNumber === 2)).toBe(true)
  })

  it('gives an unknown status no column and no row, but still reports it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const listOrders = vi.fn(async () =>
      page([order({ orderId: 'weird', orderNumber: 'ORD-9', customerName: 'Omar', status: 9 })]),
    )
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)
    await waitFor(() => expect(listOrders).toHaveBeenCalled())

    // Exactly the four board columns, and no row for the order it cannot place.
    const board = screen.getAllByRole('region')
    expect(board).toHaveLength(4)
    expect(screen.queryByText('Omar')).not.toBeInTheDocument()
    // Nothing about it reaches the screen; the console is where we see it.
    expect(screen.queryByText(/9/)).not.toBeInTheDocument()
    // The warning comes from an effect that runs after the board paints, so wait
    // for it rather than reading the spy on the render frame.
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('[orders] unknown order status codes from the API:', '9'),
    )
    warn.mockRestore()
  })

  it('treats a Closed order from the server as history, not as an unknown status', async () => {
    const listOrders = vi.fn(async (query?: { statuses?: string }) => {
      // The board asks for 0,1,3,4,5,6; the history tab asks for 5,8.
      if (query?.statuses?.split(',').includes('8')) {
        return page([order({ orderId: 'closed', orderNumber: 'ORD-CLOSED', customerName: 'Omar', status: 8 })])
      }
      return page([])
    })
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api
    const user = userEvent.setup()

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)
    await waitFor(() => expect(listOrders).toHaveBeenCalled())

    // Nothing about it is "unknown": it is a known status that lives in history.
    expect(screen.queryByRole('region', { name: t.liveOrders.columns.unknown })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = await screen.findByRole('region', { name: t.liveOrders.tabHistory })
    const row = (await within(historySection).findByText('Omar')).closest('tr')!
    expect(within(row).getByText(t.liveOrders.columns.deliveredToCustomer)).toBeInTheDocument()
  })

  it('lists a rejected order in history with its label, and never on the board', async () => {
    const listOrders = vi.fn(async (query?: { statuses?: string }) => {
      // The history tab asks for the terminal statuses; the board does not.
      if (query?.statuses?.split(',').includes('2')) {
        return page([order({ orderId: 'rejected', orderNumber: 'ORD-REJ', customerName: 'Omar', status: 2 })])
      }
      return page([])
    })
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api
    const user = userEvent.setup()

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)
    await waitFor(() => expect(listOrders).toHaveBeenCalled())

    // Four board columns, and the rejected order is not in any of them.
    expect(screen.getAllByRole('region')).toHaveLength(4)
    expect(screen.queryByText('Omar')).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = await screen.findByRole('region', { name: t.liveOrders.tabHistory })
    const row = (await within(historySection).findByText('Omar')).closest('tr')!
    expect(within(row).getByText(t.liveOrders.columns.rejected)).toBeInTheDocument()
  })

  it('lists a cancelled-by-restaurant order in history with its label', async () => {
    const listOrders = vi.fn(async (query?: { statuses?: string }) =>
      query?.statuses?.split(',').includes('7')
        ? page([order({ orderId: 'cancelled', orderNumber: 'ORD-CAN', customerName: 'Omar', status: 7 })])
        : page([]),
    )
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api
    const user = userEvent.setup()

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)
    await waitFor(() => expect(listOrders).toHaveBeenCalled())

    expect(screen.getAllByRole('region')).toHaveLength(4)
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = await screen.findByRole('region', { name: t.liveOrders.tabHistory })
    const row = (await within(historySection).findByText('Omar')).closest('tr')!
    expect(within(row).getByText(t.liveOrders.columns.cancelled)).toBeInTheDocument()
  })

  it('keeps an order with no branch and flags it instead of hiding it', async () => {
    const listOrders = vi.fn(async () =>
      page([order({ orderId: 'nobranch', orderNumber: 'ORD-NB', customerName: 'Omar', branchId: '' })]),
    )
    const api = { listOrders, getOrderDetails: vi.fn(async () => { throw new Error('no details') }) } as unknown as Api

    render(<OrdersPage t={t} lang="ar" api={api} permissions={PERMS} onToast={vi.fn()} />)

    expect(await screen.findByText('Omar')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(t.liveOrders.unknownBranchWarning, { exact: false })).toBeInTheDocument())
  })
})

describe('mapLiveOrder status handling', () => {
  it('marks an unknown code as unknown instead of guessing a real status', () => {
    const mapped = mapLiveOrder(order({ status: 9 }), 'en')
    expect(mapped.status).toBe('unknown')
    expect(mapped.statusRaw).toBe(9)
  })

  it('flags an order that carries no branch', () => {
    expect(mapLiveOrder(order({ branchId: '' }), 'en').branchUnscoped).toBe(true)
    expect(mapLiveOrder(order({ branchId: 'b1' }), 'en').branchUnscoped).toBe(false)
  })
})
