import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { OrdersHistoryTable } from './components/OrdersHistoryTable'
import { translations } from './i18n'
import type { LiveOrder } from './types'

const t = translations.en

const STATUS_CODES_FIXTURE: Record<LiveOrder['status'], number> = { new: 0, preparing: 3, ready: 4, outForDelivery: 5, deliveredToCustomer: 8, rejected: 2, cancelled: 7, unknown: 9 }

function order(id: string, status: LiveOrder['status']): LiveOrder {
  return {
    id,
    orderId: id,
    statusCode: STATUS_CODES_FIXTURE[status],
    customer: 'Customer ' + id,
    itemCount: 2,
    fulfilment: 'pickup',
    minutes: 30,
    createdAtUtc: new Date().toISOString(),
    total: 100,
    status,
    statusRaw: 8,
    branchUnscoped: false,
    payment: 'instapay',
    paymentConfirmed: true,
    lines: [],
  }
}

describe('the history badge colours', () => {
  it('keeps received green and rejected the error red, and leaves the rest alone', () => {
    render(
      <OrdersHistoryTable
        orders={[order('#A1', 'deliveredToCustomer'), order('#A2', 'rejected'), order('#A3', 'outForDelivery')]}
        filters={{ query: '', status: 'all', type: 'all', days: 'all' }}
        onFiltersChange={vi.fn()}
        t={t}
        lang="en"
        onToast={vi.fn()}
        onSelectOrder={vi.fn()}
      />,
    )

    const badge = (label: string) =>
      [...document.querySelectorAll('span')]
        .filter((node) => node.textContent?.trim() === label && node.className.includes('rounded-full'))
        .map((node) => node.className)
        .join(' | ')
    expect(badge(t.liveOrders.columns.deliveredToCustomer)).toContain('bg-mint-100')
    expect(badge(t.liveOrders.columns.rejected)).toContain('bg-error-50')
    expect(badge(t.liveOrders.columns.outForDelivery)).toContain('bg-stone-100')
  })
})
