import { describe, expect, it } from 'vitest'
import type { AdminOrderListItem } from './api/types'
import {
  BOARD_STATUS_CODES,
  HISTORY_STATUS_CODES,
  ORDER_STATUS_CODES,
  formatOrderTime,
  formatOrderTotal,
  mapAdminOrder,
  mapAdminOrders,
  formatOrderAge,
  mapLiveOrder,
  mapLiveOrderStatus,
  mapOrderStatus,
  transitionCodeFor,
} from './orders'

const item: AdminOrderListItem = {
  orderId: 'a1b2c3d4-0000-4000-8000-000000000001',
  orderNumber: 'ORD-2841',
  status: 2,
  fulfilmentType: 1,
  branchId: '00000000-0000-4000-8000-0000000000bb',
  customerName: 'Mona',
  total: 148.5,
  vatAmount: 20.79,
  createdAtUtc: '2026-11-11T09:12:00Z',
  paymentMethod: 1,
  paymentStatus: 1,
  itemCount: 3,
}

describe('mapOrderStatus', () => {
  it('keeps every backend status instead of collapsing them into one bucket', () => {
    // 0=New, 1=Accepted, 2=Rejected, 3=Preparing, 4=Ready, 5=OutForDelivery,
    // 6=Completed (pickup), 7=CancelledByRestaurant, 8=Closed
    expect(mapOrderStatus(0)).toBe('new')
    expect(mapOrderStatus(1)).toBe('preparing')
    expect(mapOrderStatus(2)).toBe('rejected')
    expect(mapOrderStatus(3)).toBe('preparing')
    expect(mapOrderStatus(4)).toBe('ready')
    expect(mapOrderStatus(5)).toBe('outForDelivery')
    expect(mapOrderStatus(6)).toBe('deliveredToCustomer')
    expect(mapOrderStatus(7)).toBe('cancelled')
    expect(mapOrderStatus(8)).toBe('deliveredToCustomer')
  })

  it('never falls back to a success status for a code it does not know', () => {
    expect(mapOrderStatus(99)).toBe('unknown')
  })
})

describe('formatOrderTotal', () => {
  it('formats EGP for English and ج.م for Arabic', () => {
    expect(formatOrderTotal(300, 'en')).toContain('EGP')
    expect(formatOrderTotal(300, 'ar')).toContain('ج.م')
  })
})

describe('formatOrderTime', () => {
  it('returns a dash for unparsable timestamps', () => {
    expect(formatOrderTime('not-a-date', 'en')).toBe('—')
  })

  it('formats a valid timestamp', () => {
    const formatted = formatOrderTime('2026-11-11T09:12:00Z', 'en')
    expect(formatted).not.toBe('—')
    expect(formatted.length).toBeGreaterThan(0)
  })
})

describe('mapAdminOrder', () => {
  it('maps an API order into the dashboard row shape', () => {
    const row = mapAdminOrder(item, 'en')
    expect(row.id).toBe('#ORD-2841')
    expect(row.customer).toBe('Mona')
    expect(row.items).toBe('—')
    expect(row.status).toBe('rejected')
    expect(row.total).toContain('EGP')
    expect(row.time).not.toBe('—')
  })

  it('falls back for missing order number and customer', () => {
    const row = mapAdminOrder({ ...item, orderNumber: null, customerName: null }, 'en')
    expect(row.id).toBe('#a1b2c3d4')
    expect(row.customer).toBe('Customer')
  })

  it('uses an Arabic customer fallback', () => {
    const row = mapAdminOrder({ ...item, customerName: '   ' }, 'ar')
    expect(row.customer).toBe('عميل')
  })

  it('maps a list of orders', () => {
    expect(mapAdminOrders([item, { ...item, orderNumber: 'ORD-2840' }], 'ar')).toHaveLength(2)
  })
})

describe('mapLiveOrderStatus', () => {
  it('maps every status in the backend enum, including the terminal ones', () => {
    expect(mapLiveOrderStatus(0)).toBe('new')
    expect(mapLiveOrderStatus(1)).toBe('preparing')
    expect(mapLiveOrderStatus(3)).toBe('preparing')
    expect(mapLiveOrderStatus(4)).toBe('ready')
    expect(mapLiveOrderStatus(5)).toBe('outForDelivery')
    expect(mapLiveOrderStatus(6)).toBe('deliveredToCustomer')
    // Terminal states are known, and history labels them.
    expect(mapLiveOrderStatus(2)).toBe('rejected')
    expect(mapLiveOrderStatus(7)).toBe('cancelled')
    // Closed (8) is where a delivery order lands once the customer has it.
    expect(mapLiveOrderStatus(8)).toBe('deliveredToCustomer')
  })
})

describe('transitionCodeFor', () => {
  it('follows the state machine: Accepted -> Preparing -> Ready -> OutForDelivery/Completed -> customer received', () => {
    expect(transitionCodeFor(1, 'delivery')).toBe(3)
    expect(transitionCodeFor(3, 'delivery')).toBe(4)
    expect(transitionCodeFor(4, 'delivery')).toBe(5)
    expect(transitionCodeFor(4, 'pickup')).toBe(6)
    expect(transitionCodeFor(0, 'delivery')).toBeNull()
    expect(transitionCodeFor(2, 'pickup')).toBeNull()
    // The handover to the driver is not the end: the customer receiving it is
    // Delivery: the customer receiving it is Closed, not Completed.
    expect(transitionCodeFor(5, 'delivery')).toBe(8)
    expect(transitionCodeFor(8, 'delivery')).toBeNull()
    // Nothing follows the customer receiving the order on the board
    expect(transitionCodeFor(6, 'delivery')).toBeNull()
    expect(transitionCodeFor(8, 'delivery')).toBeNull()
  })
})

describe('mapLiveOrder', () => {
  it('maps list items onto board cards', () => {
    const order = mapLiveOrder(item, 'en')
    expect(order.id).toBe('#ORD-2841')
    expect(order.orderId).toBe(item.orderId)
    expect(order.customer).toBe('Mona')
    expect(order.fulfilment).toBe('pickup')
    expect(order.payment).toBe('instapay')
    expect(order.paymentConfirmed).toBe(false)
    expect(order.statusCode).toBe(2)
  })

  it('does not double the hash prefix when orderNumber already starts with #', () => {
    const withHash = { ...item, orderNumber: '#ORD-20261204-0004' }
    expect(mapAdminOrder(withHash, 'ar').id).toBe('#ORD-20261204-0004')
    expect(mapLiveOrder(withHash, 'ar').id).toBe('#ORD-20261204-0004')
  })

  it('maps cash payment and delivery fulfilment', () => {
    const order = mapLiveOrder({ ...item, fulfilmentType: 0, paymentMethod: 0, paymentStatus: 3 }, 'ar')
    expect(order.fulfilment).toBe('delivery')
    expect(order.payment).toBe('cash')
    expect(order.paymentConfirmed).toBe(true)
  })
})

describe('formatOrderAge', () => {
  it('rolls minutes into hours and days instead of printing thousands of minutes', () => {
    expect(formatOrderAge(45, 'en')).toBe('45 minutes')
    expect(formatOrderAge(60, 'en')).toBe('1 hour')
    expect(formatOrderAge(150, 'en')).toBe('3 hours')
    expect(formatOrderAge(57019, 'en')).toBe('40 days')
    expect(formatOrderAge(45, 'ar')).toBe('45 دقيقة')
    expect(formatOrderAge(120, 'ar')).toBe('ساعتان')
    expect(formatOrderAge(-5, 'en')).toBe('0 minutes')
  })
})


describe('history statuses', () => {
  it('covers every terminal status the API names, and nothing still being made', () => {
    expect(HISTORY_STATUS_CODES).toEqual([2, 5, 6, 7, 8])
    // Every status the API can return is either on the board or in history.
    const board = new Set(BOARD_STATUS_CODES)
    const history = new Set(HISTORY_STATUS_CODES)
    for (const code of Object.values(ORDER_STATUS_CODES)) {
      expect(board.has(code) || history.has(code)).toBe(true)
    }
  })
})
