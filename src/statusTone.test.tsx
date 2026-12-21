import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrdersHistoryTable } from './components/OrdersHistoryTable'
import { translations } from './i18n'
import { STATUS_STYLE, statusBadgeClass } from './statusTone'
import type { LiveOrder, LiveOrderStatus } from './types'

const t = translations.ar

function order(id: string, status: LiveOrderStatus): LiveOrder {
  return {
    id,
    customer: 'Omar',
    itemCount: 1,
    fulfilment: 'delivery',
    minutes: 3,
    total: 100,
    status,
    payment: 'cash',
    lines: [],
  }
}

function badges(container: HTMLElement, status: LiveOrderStatus): HTMLElement[] {
  const label = t.liveOrders.columns[status]
  return Array.from(container.querySelectorAll<HTMLElement>('span')).filter(
    (el) => el.className.includes('rounded-full') && el.textContent === label,
  )
}

describe('status colours', () => {
  it('paints rejected and cancelled with the fixed error red, never success green', () => {
    for (const status of ['rejected', 'cancelled'] as const) {
      expect(STATUS_STYLE[status].badge).toContain('error-')
      expect(STATUS_STYLE[status].badge).not.toContain('mint')
      expect(STATUS_STYLE[status].dot).not.toContain('mint')
      expect(statusBadgeClass(status)).toBe(STATUS_STYLE[status].badge)
    }
  })

  it('never lets the tenant brand colour or the error red into the in-flight statuses', () => {
    // A red-branded tenant turns every brand-* class red, so the delivered-to-driver
    // pill must not borrow it, and it must never wear the error red either.
    for (const status of ['outForDelivery'] as const) {
      expect(STATUS_STYLE[status].badge).not.toContain('brand-')
      expect(STATUS_STYLE[status].badge).not.toContain('error-')
      expect(STATUS_STYLE[status].dot).not.toContain('brand-')
      expect(STATUS_STYLE[status].dot).not.toContain('error-')
    }
  })

  it('keeps green for the positive end states only', () => {
    const green = (Object.keys(STATUS_STYLE) as LiveOrderStatus[])
      .filter((status) => STATUS_STYLE[status].badge.includes('mint'))
      .sort()
    expect(green).toEqual(['deliveredToCustomer', 'ready'])
  })

  it('renders a rejected order with the red badge and not the green one', () => {
    const { container } = render(
      <OrdersHistoryTable
        orders={[order('ORD-2', 'rejected'), order('ORD-8', 'deliveredToCustomer')]}
        t={t}
        lang="ar"
        onToast={vi.fn()}
      />,
    )

    const rejected = badges(container, 'rejected')
    expect(rejected.length).toBeGreaterThan(0)
    for (const badge of rejected) {
      expect(badge.className).toContain('bg-error-50')
      expect(badge.className).toContain('text-error-700')
      expect(badge.className).not.toContain('mint')
      expect(badge.className).not.toContain('bg-gold-50')
    }

    const received = badges(container, 'deliveredToCustomer')
    expect(received.length).toBeGreaterThan(0)
    for (const badge of received) {
      expect(badge.className).toContain('mint')
      expect(badge.className).not.toContain('error-')
    }
  })
})
