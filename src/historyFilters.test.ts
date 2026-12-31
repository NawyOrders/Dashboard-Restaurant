import { describe, expect, it } from 'vitest'
import { DEFAULT_HISTORY_FILTERS, filterHistoryRows, historyQueryFor, historyWindow, statusCodesFor } from './historyFilters'
import type { LiveOrder } from './types'

const NOW = new Date(2026, 11, 21, 15)

function order(id: string, overrides: Partial<LiveOrder> = {}): LiveOrder {
  return {
    id,
    orderId: id,
    statusCode: 8,
    customer: 'Customer',
    itemCount: 2,
    fulfilment: 'pickup',
    minutes: 10,
    createdAtUtc: NOW.toISOString(),
    total: 100,
    status: 'deliveredToCustomer',
    statusRaw: 8,
    branchUnscoped: false,
    payment: 'cash',
    paymentConfirmed: true,
    lines: [],
    ...overrides,
  }
}

describe('history filters', () => {
  const rows = [
    order('#1', { statusCode: 8, createdAtUtc: new Date(2026, 11, 21, 10).toISOString(), fulfilment: 'delivery', customer: 'Mona' }),
    order('#2', { statusCode: 5, createdAtUtc: new Date(2026, 11, 18, 10).toISOString(), status: 'outForDelivery', customer: 'Ahmed' }),
    order('#3', { statusCode: 2, createdAtUtc: new Date(2026, 10, 20, 10).toISOString(), status: 'rejected', customer: 'Sara' }),
  ]

  it('maps each status choice to the API codes it means', () => {
    expect(statusCodesFor('all', [2, 5, 6, 7, 8])).toEqual([2, 5, 6, 7, 8])
    expect(statusCodesFor('received', [2, 5, 6, 7, 8])).toEqual([6, 8])
    expect(statusCodesFor('outForDelivery', [2, 5, 6, 7, 8])).toEqual([5])
    expect(statusCodesFor('rejected', [2, 5, 6, 7, 8])).toEqual([2])
    expect(statusCodesFor('cancelled', [2, 5, 6, 7, 8])).toEqual([7])
  })

  it('builds the date range from real instants and puts it on the wire', () => {
    expect(historyWindow('all', NOW)).toEqual({})
    expect(historyWindow('today', NOW).from?.getHours()).toBe(0)
    expect(historyWindow('7', NOW).from?.getDate()).toBe(15)
    expect(historyWindow('30', NOW).from?.getDate()).toBe(22)

    const query = historyQueryFor({ ...DEFAULT_HISTORY_FILTERS, days: '7', status: 'received', query: ' ORD-1 ' }, [2, 5, 6, 7, 8], NOW)
    expect(query.statuses).toBe('6,8')
    expect(query.search).toBe('ORD-1')
    expect(query.fromDate).toBe(new Date(2026, 11, 15, 0, 0, 0, 0).toISOString())
    expect(typeof query.toDate).toBe('string')
  })

  it('filters what is on screen for every control', () => {
    const all = DEFAULT_HISTORY_FILTERS
    expect(filterHistoryRows(rows, all, NOW)).toHaveLength(3)
    expect(filterHistoryRows(rows, { ...all, status: 'received' }, NOW).map((r) => r.id)).toEqual(['#1'])
    expect(filterHistoryRows(rows, { ...all, status: 'rejected' }, NOW).map((r) => r.id)).toEqual(['#3'])
    expect(filterHistoryRows(rows, { ...all, type: 'delivery' }, NOW).map((r) => r.id)).toEqual(['#1'])
    expect(filterHistoryRows(rows, { ...all, days: '7' }, NOW).map((r) => r.id)).toEqual(['#1', '#2'])
    expect(filterHistoryRows(rows, { ...all, days: 'today' }, NOW).map((r) => r.id)).toEqual(['#1'])
    expect(filterHistoryRows(rows, { ...all, query: 'ahmed' }, NOW).map((r) => r.id)).toEqual(['#2'])
  })
})
