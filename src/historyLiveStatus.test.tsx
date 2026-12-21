import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from './api/mockApi'
import { PERMISSIONS } from './authz'
import { translations } from './i18n'
import OrdersPage from './pages/OrdersPage'

const t = translations.en
const PERMS = [PERMISSIONS.ordersView, PERMISSIONS.ordersReceive, PERMISSIONS.ordersAccept, PERMISSIONS.ordersReject, PERMISSIONS.ordersStatusUpdate]

describe('a status filter the loaded page does not contain', () => {
  it('re-queries the API so picking New returns the new order', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="en" api={api} permissions={PERMS} onToast={vi.fn()} />)
    await screen.findByRole('region', { name: t.liveOrders.columns.new })
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    await waitFor(() => expect(screen.getByText('ORD-2833', { exact: false })).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText(t.liveOrders.history.allStatuses), 'new')
    await new Promise((r) => setTimeout(r, 800))
    expect(document.body.textContent ?? '').toContain('ORD-2841')
  })
})
