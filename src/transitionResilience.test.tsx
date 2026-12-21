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
    getOrderDetails: vi.fn(async () => ({ status: 5, items: [], payment: null }) as never),
    transitionOrderStatus: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as Api
}

function page(api: Api, refreshKey = 0, onToast = vi.fn(), onOrdersChanged = vi.fn()) {
  return (
    <OrdersPage
      t={t}
      lang="ar"
      api={api}
      permissions={PERMS}
      refreshKey={refreshKey}
      onToast={onToast}
      onOrdersChanged={onOrdersChanged}
    />
  )
}

async function deliverButton() {
  const readyColumn = await screen.findByRole('region', { name: t.liveOrders.columns.ready })
  const card = (await within(readyColumn).findByText('Omar')).closest('article')!
  return within(card).getByRole('button', { name: t.liveOrders.deliver })
}

describe('order transitions under a live board', () => {
  it('completes when the board refreshes mid-flight', async () => {
    let settle: (() => void) | null = null
    const transitionOrderStatus = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve
        }),
    )
    const api = boardApi({ transitionOrderStatus })
    const onToast = vi.fn()
    const user = userEvent.setup()

    const { rerender } = render(page(api, 0, onToast))
    await user.click(await deliverButton())
    await waitFor(() => expect(transitionOrderStatus).toHaveBeenCalledWith('order-1', 5))

    // A realtime refresh lands while the mutation is still in flight.
    const callsBeforeRefresh = vi.mocked(api.listOrders).mock.calls.length
    rerender(page(api, 1, onToast))
    await waitFor(() => expect(vi.mocked(api.listOrders).mock.calls.length).toBeGreaterThan(callsBeforeRefresh))

    settle!()

    await waitFor(() => expect(onToast).toHaveBeenCalledWith(t.liveOrders.moved))
    expect(screen.queryByText(t.liveOrders.transitionError)).not.toBeInTheDocument()
    const courierColumn = await screen.findByRole('region', { name: t.liveOrders.columns.outForDelivery })
    expect(within(courierColumn).getByText('Omar')).toBeInTheDocument()
  })

  it('sends one request when the button is tapped twice', async () => {
    let settle: (() => void) | null = null
    const transitionOrderStatus = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve
        }),
    )
    const api = boardApi({ transitionOrderStatus })
    const user = userEvent.setup()

    render(page(api))
    const button = await deliverButton()
    await user.click(button)
    await user.click(button)
    await waitFor(() => expect(transitionOrderStatus).toHaveBeenCalledTimes(1))

    settle!()
    await waitFor(() => expect(transitionOrderStatus).toHaveBeenCalledTimes(1))
  })

  it('reports success when a timed-out request did land', async () => {
    const api = boardApi({
      transitionOrderStatus: vi.fn(async () => {
        throw new ApiError('timeout')
      }),
      // The server already has the order where the tap wanted it.
      getOrderDetails: vi.fn(async () => ({ status: 5, items: [], payment: null }) as never),
    })
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(page(api, 0, onToast))
    await user.click(await deliverButton())

    await waitFor(() => expect(onToast).toHaveBeenCalledWith(t.liveOrders.moved))
    expect(screen.queryByText(t.liveOrders.transitionTimeout)).not.toBeInTheDocument()
    expect(screen.queryByText(t.liveOrders.transitionError)).not.toBeInTheDocument()
  })

  it('says the request timed out when it did not land, not the generic line', async () => {
    const api = boardApi({
      transitionOrderStatus: vi.fn(async () => {
        throw new ApiError('timeout')
      }),
      getOrderDetails: vi.fn(async () => ({ status: 4, items: [], payment: null }) as never),
    })
    const user = userEvent.setup()

    render(page(api))
    await user.click(await deliverButton())

    expect(await screen.findByText(t.liveOrders.transitionTimeout)).toBeInTheDocument()
    expect(screen.queryByText(t.liveOrders.transitionError)).not.toBeInTheDocument()
  })

  it('still says the server rejected the step when it refused it', async () => {
    const api = boardApi({
      transitionOrderStatus: vi.fn(async () => {
        throw new ApiError('conflict')
      }),
    })
    const user = userEvent.setup()

    render(page(api))
    await user.click(await deliverButton())

    expect(await screen.findByText(t.liveOrders.transitionConflict)).toBeInTheDocument()
    // A refusal is not ambiguous, so nothing is re-read.
    expect(api.getOrderDetails).not.toHaveBeenCalledWith('order-1')
  })
})
