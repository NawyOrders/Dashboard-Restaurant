import type { AdminOrderListItem } from './api/types'
import type { Lang } from './i18n'
import { countNoun } from './plural'
import type { LiveOrder, LiveOrderStatus, OrderRow } from './types'

// OrderStatus codes from the API reference: 0=New, 1=Accepted, 2=Rejected
export const LIVE_STATUS_BY_CODE: Record<number, LiveOrderStatus> = {
  0: 'new',
  1: 'preparing',
  3: 'preparing',
  4: 'ready',
  5: 'outForDelivery',
  // Completed (6) is the pickup end state; Closed (8) is where a delivery order
  // lands once the customer has it. Both mean "the customer received it".
  6: 'deliveredToCustomer',
  8: 'deliveredToCustomer',
  // Terminal states the board never shows, but history must label correctly.
  2: 'rejected',
  7: 'cancelled',
}

// The statuses the live board can actually show, and nothing else. Accepted (1)
// belongs here: it is the order the restaurant is working on, and it renders in
// the preparing column. Completed pickup (6) and Closed (8) are deliberately
// absent, because both mean the customer has the order and both live in history.
// Asking for a status the board has no column for only fetches orders that can
// never appear.
// The API's OrderStatus enum, name by name, with the code this build uses for
// each. Requests are written from these names and responses are read back
// through them, so the two can never drift.
export const ORDER_STATUS_CODES: Record<string, number> = {
  New: 0,
  Accepted: 1,
  Rejected: 2,
  Preparing: 3,
  Ready: 4,
  OutForDelivery: 5,
  Completed: 6,
  CancelledByRestaurant: 7,
  Closed: 8,
}

export const BOARD_STATUS_CODES = [0, 1, 3, 4, 5]

// The statuses an order is still being made in; the board's working set.
const LIVE_STATUS_CODES = new Set([0, 1, 3, 4])

// The history tab holds every status an order can reach once it leaves that
// working set - rejected, handed to the driver, completed pickup, cancelled by
// the restaurant, received - taken from the enum itself rather than typed out,
// so a status the API adds lands in history instead of vanishing.
export const HISTORY_STATUS_CODES: number[] = Object.values(ORDER_STATUS_CODES).filter(
  (code) => !LIVE_STATUS_CODES.has(code),
)

// Anything outside this map is a code the backend added that this build does not
// know: it is logged to the console and never rendered.
export function mapLiveOrderStatus(code: number): LiveOrderStatus | null {
  return LIVE_STATUS_BY_CODE[code] ?? null
}

// Next transition-status target, following the backend's documented state
// machine: Accepted -> Preparing -> Ready -> OutForDelivery for delivery orders
// (-> Closed once the customer has it) and Completed for pickup orders.
// Anything else is invalid.
export function transitionCodeFor(currentCode: number, fulfilment: 'delivery' | 'pickup'): number | null {
  if (currentCode === 1) return 3
  if (currentCode === 3) return 4
  if (currentCode === 4) return fulfilment === 'pickup' ? 6 : 5
  // A delivery order that left with the driver is Closed when the customer
  // receives it. Sending Completed (6) here is what the backend rejects.
  if (currentCode === 5) return 8
  return null
}

// Arabic UI keeps Latin digits to match the product design.
export function numberLocale(lang: Lang): string {
  return lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'
}

// The dashboard row model carries the same status the board uses. Collapsing
// rejected (2), cancelled (7) and closed (8) into one "done" bucket is what made
// a rejected order read as green in the Home table.
export function mapOrderStatus(code: number): LiveOrderStatus {
  return LIVE_STATUS_BY_CODE[code] ?? 'unknown'
}

export function formatOrderTotal(total: number, lang: Lang): string {
  const currency = lang === 'ar' ? 'ج.م' : 'EGP'
  return `${currency} ${new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 2 }).format(total)}`
}

export function formatNumber(value: number, lang: Lang, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits }).format(value)
}

export function orderTotalValue(row: OrderRow): number {
  if (typeof row.totalValue === 'number' && Number.isFinite(row.totalValue)) return row.totalValue
  const normalized = row.total.replace(/[^\d.,-]/g, '').replace(/,/g, '')
  const value = Number.parseFloat(normalized)
  return Number.isFinite(value) ? value : 0
}

/**
 * How long an order has been waiting, in the unit a person would say out loud:
 * minutes under an hour, hours under a day, days after that.
 */
export function formatOrderAge(minutes: number, lang: Lang): string {
  const safe = Math.max(0, Math.round(minutes))
  if (safe < 60) return countNoun(lang, 'minutes', safe)
  const hours = Math.round(safe / 60)
  if (hours < 24) return countNoun(lang, 'hours', hours)
  return countNoun(lang, 'days', Math.round(hours / 24))
}

export function formatOrderTime(iso: string, lang: Lang): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(numberLocale(lang), {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatDisplayOrderId(orderNumber: string | null | undefined, orderId: string): string {
  const raw = (orderNumber?.trim() || orderId.slice(0, 8)).replace(/^#+/, '')
  return `#${raw}`
}

// The admin list endpoint does not return line items
export function mapAdminOrder(item: AdminOrderListItem, lang: Lang): OrderRow {
  return {
    id: formatDisplayOrderId(item.orderNumber, item.orderId),
    customer: item.customerName?.trim() || (lang === 'ar' ? 'عميل' : 'Customer'),
    items: '—',
    total: formatOrderTotal(item.total, lang),
    totalValue: item.total,
    status: mapOrderStatus(item.status),
    time: formatOrderTime(item.createdAtUtc, lang),
  }
}

export function mapAdminOrders(items: AdminOrderListItem[], lang: Lang): OrderRow[] {
  return items.map((item) => mapAdminOrder(item, lang))
}

// The admin list endpoint returns the item count but not the line items, so the
// board shows the real count and the details drawer still fetches the lines.
export function mapLiveOrder(item: AdminOrderListItem, lang: Lang): LiveOrder {
  const created = Date.parse(item.createdAtUtc)
  const minutes = Number.isFinite(created) ? Math.max(0, Math.round((Date.now() - created) / 60_000)) : 0
  return {
    id: formatDisplayOrderId(item.orderNumber, item.orderId),
    orderId: item.orderId,
    statusCode: item.status,
    customer: item.customerName?.trim() || (lang === 'ar' ? 'عميل' : 'Customer'),
    itemCount: item.itemCount ?? 0,
    fulfilment: item.fulfilmentType === 1 ? 'pickup' : 'delivery',
    minutes,
    createdAtUtc: item.createdAtUtc,
    total: item.total,
    status: mapLiveOrderStatus(item.status) ?? 'unknown',
    statusRaw: item.status,
    branchUnscoped: !item.branchId,
    payment: item.paymentMethod === 0 ? 'cash' : item.paymentMethod === 2 ? 'wallet' : 'instapay',
    paymentConfirmed: item.paymentStatus === 3,
    paymentStatus: item.paymentStatus ?? undefined,
    lines: [],
  }
}

export function statusOf(row: OrderRow, statuses: Record<string, LiveOrderStatus>): LiveOrderStatus {
  return statuses[row.id] ?? row.status
}

export function parseItems(items: string): string[] {
  return items
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function matchesQuery(row: OrderRow, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [row.id, row.customer, row.items, row.total].join(' ').toLowerCase().includes(needle)
}

export function filterOrders(
  rows: OrderRow[],
  statuses: Record<string, LiveOrderStatus>,
  query: string,
  status: LiveOrderStatus | 'all' = 'all',
): OrderRow[] {
  return rows.filter((row) => {
    if (status !== 'all' && statusOf(row, statuses) !== status) return false
    return matchesQuery(row, query)
  })
}
