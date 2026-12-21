import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrdersHistoryTable } from './components/OrdersHistoryTable'
import { translations } from './i18n'
import { STATUS_STYLE, brandSwatchIsSafe, statusBadgeClass, statusStyleFor } from './statusTone'
import type { LiveOrder, LiveOrderStatus } from './types'

const t = translations.ar

const STATUS_CODES_FIXTURE: Record<LiveOrder['status'], number> = { new: 0, preparing: 3, ready: 4, outForDelivery: 5, deliveredToCustomer: 8, rejected: 2, cancelled: 7, unknown: 9 }

function order(id: string, status: LiveOrderStatus): LiveOrder {
  return {
    id,
    statusCode: STATUS_CODES_FIXTURE[status],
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

  it('keeps green for the live positive state only', () => {
    const green = (Object.keys(STATUS_STYLE) as LiveOrderStatus[])
      .filter((status) => STATUS_STYLE[status].badge.includes('mint'))
      .sort()
    expect(green).toEqual(['ready'])
  })

  it('renders a rejected order with the red badge and not the green one', () => {
    const { container } = render(
      <OrdersHistoryTable
        orders={[order('ORD-2', 'rejected'), order('ORD-8', 'deliveredToCustomer')]}
        filters={{ query: '', status: 'all', type: 'all', days: 'all' }}
        onFiltersChange={vi.fn()}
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
      // Terminal: its own fixed treatment, never the tenant hue and never red.
      expect(badge.className).not.toContain('error-')
      expect(badge.className).not.toContain('brand-')
    }
  })
})

describe('the brand-aware rule', () => {
  it('refuses a brand that is red or near-red', () => {
    // Red, deep orange, maroon, brown: all too close to the error hue.
    for (const swatch of ['220 38 38', '194 65 12', '127 29 29', '120 53 15']) {
      expect(brandSwatchIsSafe(swatch)).toBe(false)
    }
  })

  it('refuses a brand that is washed out, too dark or too light', () => {
    expect(brandSwatchIsSafe('156 163 175')).toBe(false) // grey, no hue to trust
    expect(brandSwatchIsSafe('15 23 42')).toBe(false) // near-black
    expect(brandSwatchIsSafe('240 249 255')).toBe(false) // near-white
    expect(brandSwatchIsSafe(null)).toBe(false)
    expect(brandSwatchIsSafe('not a colour')).toBe(false)
  })

  it('accepts a green or a blue brand', () => {
    expect(brandSwatchIsSafe('22 163 74')).toBe(true)
    expect(brandSwatchIsSafe('37 99 235')).toBe(true)
  })

  it('never themes the error states, whichever brand is in play', () => {
    for (const brandSafe of [true, false]) {
      expect(statusStyleFor('rejected', brandSafe).badge).toContain('error-')
      expect(statusStyleFor('cancelled', brandSafe).badge).toContain('error-')
      expect(statusStyleFor('rejected', brandSafe).badge).not.toContain('brand-')
    }
  })

  it('uses four separated steps when the brand is safe, and the fixed set when it is not', () => {
    const live = ['new', 'preparing', 'outForDelivery', 'deliveredToCustomer'] as const
    const badges = live.map((status) => statusStyleFor(status, true).badge)
    expect(new Set(badges).size).toBe(badges.length)
    // The brand carries the two in-kitchen states; delivered-to-driver stays
    // neutral so it cannot blur into preparing on a same-hue brand, and the
    // received state stays the fixed mint.
    for (const status of ['new', 'preparing'] as const) {
      expect(statusStyleFor(status, true).badge).toContain('brand-')
      expect(statusStyleFor(status, false).badge).not.toContain('brand-')
    }
    expect(statusStyleFor('outForDelivery', true).badge).toBe(statusStyleFor('outForDelivery', false).badge)
    expect(statusStyleFor('outForDelivery', true).badge).not.toContain('brand-')
    // Ready stays the fixed positive mint, and the received state is fixed and
    // terminal, so neither follows the tenant hue.
    expect(statusStyleFor('ready', true).badge).toBe(statusStyleFor('ready', false).badge)
    expect(statusStyleFor('deliveredToCustomer', true).badge).toBe(statusStyleFor('deliveredToCustomer', false).badge)
    expect(statusStyleFor('deliveredToCustomer', true).badge).not.toContain('brand-')
  })
})
