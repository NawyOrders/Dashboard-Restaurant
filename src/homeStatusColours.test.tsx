import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrderDetails } from './components/Dialogs'
import { OrdersTable } from './components/OrdersTable'
import { translations } from './i18n'
import type { LiveOrderStatus, OrderRow } from './types'

const t = translations.ar

function row(id: string, status: LiveOrderStatus): OrderRow {
  return { id, customer: 'Omar', items: '—', total: 'ج.م 100', status, time: '10:00' }
}

function badges(container: HTMLElement, label: string): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('span')).filter(
    (el) => el.textContent === label && el.className.includes('inline-flex'),
  )
}

describe('Home table status colours', () => {
  it('shows a rejected order red with its own label, never Done', () => {
    const { container } = render(
      <OrdersTable
        t={t}
        orders={[row('#ORD-2', 'rejected'), row('#ORD-8', 'deliveredToCustomer')]}
        statuses={{}}
        query=""
        onSelect={vi.fn()}
        onViewAll={vi.fn()}
      />,
    )

    const rejected = badges(container, t.liveOrders.columns.rejected)
    expect(rejected.length).toBeGreaterThan(0)
    for (const badge of rejected) {
      expect(badge.className).toContain('bg-error-50')
      expect(badge.className).not.toContain('mint')
    }

    // Nothing in this table may call a rejected order done.
    expect(container.textContent).not.toContain(t.orders.status.done)

    const received = badges(container, t.liveOrders.columns.deliveredToCustomer)
    expect(received.length).toBeGreaterThan(0)
    for (const badge of received) {
      // The received state is terminal: fixed treatment, never the tenant hue.
      expect(badge.className).not.toContain('error-')
      expect(badge.className).not.toContain('brand-')
    }
  })

  it('does not paint a cancelled order green either', () => {
    const { container } = render(
      <OrdersTable
        t={t}
        orders={[row('#ORD-7', 'cancelled')]}
        statuses={{}}
        query=""
        onSelect={vi.fn()}
        onViewAll={vi.fn()}
      />,
    )

    const cancelled = badges(container, t.liveOrders.columns.cancelled)
    expect(cancelled.length).toBeGreaterThan(0)
    for (const badge of cancelled) {
      expect(badge.className).toContain('error-')
      expect(badge.className).not.toContain('mint')
    }
  })
})

describe('legacy order dialogs', () => {
  it('renders a rejected order with the error red, not the success green', () => {
    const order = row('#ORD-2', 'rejected')
    const { container } = render(
      <OrderDetails t={t} order={order} status="rejected" onClose={vi.fn()} onUpdateStatus={vi.fn()} />,
    )

    const rejected = badges(container, t.liveOrders.columns.rejected)
    expect(rejected.length).toBeGreaterThan(0)
    for (const badge of rejected) {
      expect(badge.className).toContain('bg-error-50')
      expect(badge.className).not.toContain('mint')
    }
  })

  it('does not fall back to a success colour for a status it does not know', () => {
    const order = row('#ORD-9', 'unknown')
    const { container } = render(
      <OrderDetails t={t} order={order} status="unknown" onClose={vi.fn()} onUpdateStatus={vi.fn()} />,
    )

    const unknown = badges(container, t.liveOrders.columns.unknown)
    expect(unknown.length).toBeGreaterThan(0)
    for (const badge of unknown) expect(badge.className).not.toContain('mint')
  })
})
