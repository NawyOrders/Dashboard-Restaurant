import type { LiveOrder } from './types'

// The history toolbar: one search box, one status, one type and one date range.
export type HistoryStatusFilter =
  | 'all'
  | 'received'
  | 'outForDelivery'
  | 'rejected'
  | 'cancelled'
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
export type HistoryTypeFilter = 'all' | 'delivery' | 'pickup'
export type HistoryDaysFilter = 'all' | 'today' | '7' | '30'

export type HistoryFilters = {
  query: string
  status: HistoryStatusFilter
  type: HistoryTypeFilter
  days: HistoryDaysFilter
}

export const DEFAULT_HISTORY_FILTERS: HistoryFilters = { query: '', status: 'all', type: 'all', days: 'all' }

// Which order statuses each choice asks for. "Received" is both end states the
// API has for a finished order: Completed (pickup) and Closed (delivery).
const STATUS_CODES: Record<HistoryStatusFilter, number[]> = {
  all: [],
  // Received is the two end states the API has for a finished order: Completed
  // (pickup) and Closed (delivery).
  received: [6, 8],
  outForDelivery: [5],
  rejected: [2],
  cancelled: [7],
  new: [0],
  accepted: [1],
  preparing: [3],
  ready: [4],
}

export function statusCodesFor(filter: HistoryStatusFilter, allCodes: readonly number[]): number[] {
  return filter === 'all' ? [...allCodes] : STATUS_CODES[filter]
}

/**
 * The date range as real instants, so the same window can be sent to the API as
 * fromDate/toDate and applied to the rows already on screen.
 */
export function historyWindow(days: HistoryDaysFilter, now: Date = new Date()): { from?: Date; to?: Date } {
  if (days === 'all') return {}
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (days === 'today') return { from: startOfToday, to: now }
  const span = days === '7' ? 7 : 30
  const from = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), startOfToday.getDate() - (span - 1))
  return { from, to: now }
}

export function historyQueryFor(filters: HistoryFilters, allCodes: readonly number[]): { statuses: string; fromDate?: string; toDate?: string; search?: string } {
  const window = historyWindow(filters.days)
  const search = filters.query.trim()
  return {
    statuses: statusCodesFor(filters.status, allCodes).join(','),
    fromDate: window.from?.toISOString(),
    toDate: window.to?.toISOString(),
    search: search || undefined,
  }
}

/**
 * The filters applied to what is on screen. The API is asked for the same
 * thing, and this is the guarantee that a filter always changes the list even
 * when a server ignores a parameter it documents.
 */
export function filterHistoryRows(rows: LiveOrder[], filters: HistoryFilters, now: Date = new Date()): LiveOrder[] {
  const wanted = STATUS_CODES[filters.status]
  const window = historyWindow(filters.days, now)
  const needle = filters.query.trim().toLowerCase()
  return rows.filter((order) => {
    if (wanted.length > 0 && !wanted.includes(order.statusCode ?? -1)) return false
    if (filters.type !== 'all' && order.fulfilment !== filters.type) return false
    if (window.from || window.to) {
      const created = order.createdAtUtc ? Date.parse(order.createdAtUtc) : Number.NaN
      if (!Number.isFinite(created)) return false
      if (window.from && created < window.from.getTime()) return false
      if (window.to && created > window.to.getTime()) return false
    }
    if (!needle) return true
    return [order.id, order.customer, order.phone ?? ''].join(' ').toLowerCase().includes(needle)
  })
}
