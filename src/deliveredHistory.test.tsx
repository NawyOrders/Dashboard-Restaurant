import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from './api'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import OrdersPage from './pages/OrdersPage'

const t = translations.en
const PERMS = [PERMISSIONS.ordersView, PERMISSIONS.ordersReceive, PERMISSIONS.ordersAccept, PERMISSIONS.ordersReject, PERMISSIONS.ordersStatusUpdate]

// The payload the tenant returns once a delivery order is Closed
const delivered = {
  orderId: '22222222-2222-4222-8222-222222222222',
  orderNumber: 'ORD-9001',
  status: 8,
  fulfilmentType: 0,
  branchId: 'b1',
  customerName: 'Delivered Customer',
  total: 210,
  vatAmount: null,
  createdAtUtc: new Date(Date.now() - 3_600_000).toISOString(),
  paymentMethod: 1,
  paymentStatus: 3,
  itemCount: null,
}

function paged(items: unknown[]) {
  return { items, totalCount: items.length, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false }
}

describe('a delivered order in the history', () => {
  it('is listed with its final state', async () => {
    const listOrders = vi.fn(async (query: { statuses?: string } = {}) => (query.statuses ? paged([delivered]) : paged([])))
    const api = { listOrders, getOrderDetails: vi.fn(async () => ({ items: [] })), transitionOrderStatus: vi.fn() } as unknown as Api
    render(<OrdersPage t={t} lang="en" api={api} permissions={PERMS} onToast={vi.fn()} />)

    const user = userEvent.setup()
    await screen.findByRole('region', { name: t.liveOrders.columns.new })
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    await waitFor(() => expect(screen.getByText('ORD-9001', { exact: false })).toBeInTheDocument(), { timeout: 4000 })
    expect(screen.getByText('Delivered Customer')).toBeInTheDocument()
    expect(screen.getAllByText(t.liveOrders.columns.deliveredToCustomer).length).toBeGreaterThan(0)
  })
})
