import { useEffect, useRef, useState } from 'react'
import type { Api } from './api'
import type { AdminOrderListItem, ListOrdersQuery } from './api/types'
import { listScopedOrdersPage } from './branches/scopedOrders'
import type { Lang } from './i18n'
import { BOARD_STATUS_CODES, HISTORY_STATUS_CODES, mapAdminOrders, mapLiveOrder } from './orders'
import type { OrderPlacedNotificationPayload, OrderPlacedSource } from './realtime/ordersHub'
import { DEFAULT_HISTORY_FILTERS, historyQueryFor, type HistoryFilters } from './historyFilters'
import type { LiveOrder, OrderRow } from './types'

export type OrdersLoadState = 'loading' | 'ready' | 'error'

export type RemoteOrders = {
  state: OrdersLoadState
  rows: OrderRow[]
  reload: () => void
}

// Fetches restaurant-scoped orders through the Api contract
export function useOrders(
  api: Api | null,
  lang: Lang,
  branchId?: string | null,
  refreshKey = 0,
  allowedBranchIds?: readonly string[] | null,
): RemoteOrders {
  const [state, setState] = useState<OrdersLoadState>(api ? 'loading' : 'ready')
  const [rows, setRows] = useState<OrderRow[]>([])
  const [nonce, setNonce] = useState(0)
  const loadedScopeRef = useRef<string | null>(null)
  const allowedKey = allowedBranchIds?.join(',') ?? '*'

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    const scope = `${lang}:${branchId ?? `all:${allowedKey}`}`
    if (loadedScopeRef.current !== scope) {
      setState('loading')
    }
    listScopedOrdersPage(api, { pageNumber: 1, pageSize: 20 }, branchId, allowedBranchIds, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = scope
        setRows(mapAdminOrders(page.items, lang))
        setState('ready')
      })
      .catch(() => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = null
        setRows([])
        setState('error')
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, lang, nonce, branchId, allowedKey, refreshKey])

  return { state, rows, reload: () => setNonce((value) => value + 1) }
}

export type RemoteLiveOrders = {
  state: OrdersLoadState
  orders: LiveOrder[]
  /** What the failed fetch threw, so the panel can say which failure it was. */
  error: unknown
  /** Orders the server returned for a branch outside this viewer's access. */
  hiddenBranchCount: number
  reload: () => void
}

const BOARD_PAGE_SIZE = 100
const BOARD_MAX_PAGES = 10

/**
 * The board asks for the statuses it shows instead of "whatever the server puts
 * on page one", then keeps paging as a safety net: a new order is in the data
 * whatever the restaurant's total order count is.
 */
async function collectOrders(
  api: Api,
  statuses: readonly number[] | null,
  branchId: string | null | undefined,
  allowedBranchIds: readonly string[] | null | undefined,
  signal: AbortSignal,
  onHiddenBranchOrder: (order: AdminOrderListItem) => void,
): Promise<AdminOrderListItem[]> {
  const items: AdminOrderListItem[] = []
  for (let pageNumber = 1; pageNumber <= BOARD_MAX_PAGES; pageNumber += 1) {
    const query: ListOrdersQuery = {
      pageNumber,
      pageSize: BOARD_PAGE_SIZE,
      ...(statuses ? { statuses: statuses.join(',') } : {}),
    }
    const page = await listScopedOrdersPage(api, query, branchId, allowedBranchIds, signal, onHiddenBranchOrder)
    items.push(...page.items)
    if (!page.hasNextPage || page.items.length === 0) break
  }
  return items
}

async function loadStatusOrders(
  api: Api,
  statuses: readonly number[],
  branchId: string | null | undefined,
  allowedBranchIds: readonly string[] | null | undefined,
  signal: AbortSignal,
  onHiddenBranchOrder: (order: AdminOrderListItem) => void,
): Promise<AdminOrderListItem[]> {
  try {
    return await collectOrders(api, statuses, branchId, allowedBranchIds, signal, onHiddenBranchOrder)
  } catch (error) {
    if (signal.aborted) throw error
    // A server that does not accept the statuses filter still gets a board,
    // just an unfiltered one; paging still protects the new orders.
    return collectOrders(api, null, branchId, allowedBranchIds, signal, onHiddenBranchOrder)
  }
}

// Fetches the restaurant-scoped order list for the live board
export function useLiveOrders(
  api: Api | null,
  lang: Lang,
  live?: OrderPlacedSource | null,
  onOrderPlaced?: (payload: OrderPlacedNotificationPayload) => void,
  branchId?: string | null,
  refreshKey = 0,
  allowedBranchIds?: readonly string[] | null,
): RemoteLiveOrders {
  const [state, setState] = useState<OrdersLoadState>(api ? 'loading' : 'ready')
  const [orders, setOrders] = useState<LiveOrder[]>([])
  const [nonce, setNonce] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [hiddenBranchCount, setHiddenBranchCount] = useState(0)
  const loadedScopeRef = useRef<string | null>(null)
  const allowedKey = allowedBranchIds?.join(',') ?? '*'

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    const scope = `${lang}:${branchId ?? `all:${allowedKey}`}`
    if (loadedScopeRef.current !== scope) {
      setState('loading')
    }
    let hidden = 0
    loadStatusOrders(api, BOARD_STATUS_CODES, branchId, allowedBranchIds, controller.signal, () => {
      hidden += 1
    })
      .then((items) => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = scope
        setHiddenBranchCount(hidden)
        setOrders(items.map((item) => mapLiveOrder(item, lang)))
        setError(null)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = null
        setOrders([])
        setError(caught)
        setState('error')
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, lang, nonce, branchId, allowedKey, refreshKey])

  // A new order pushed over SignalR re-runs the list fetch so the board reflects it
  useEffect(() => {
    if (!live) return
    return live.subscribe((payload) => {
      onOrderPlaced?.(payload)
      setNonce((value) => value + 1)
    })
  }, [live, onOrderPlaced])

  return { state, orders, error, hiddenBranchCount, reload: () => setNonce((value) => value + 1) }
}

/**
 * The history fetch with the toolbar's filters on the wire: the statuses the
 * chosen status needs, the date range, and the search term, all in the names
 * and formats GET /api/v1/admin/orders documents.
 */
async function loadHistoryOrders(
  api: Api,
  query: { statuses: string; fromDate?: string; toDate?: string; search?: string },
  branchId: string | null | undefined,
  allowedBranchIds: readonly string[] | null | undefined,
  signal: AbortSignal,
): Promise<AdminOrderListItem[]> {
  const items: AdminOrderListItem[] = []
  for (let pageNumber = 1; pageNumber <= BOARD_MAX_PAGES; pageNumber += 1) {
    const page = await listScopedOrdersPage(
      api,
      {
        pageNumber,
        pageSize: BOARD_PAGE_SIZE,
        statuses: query.statuses,
        fromDate: query.fromDate,
        toDate: query.toDate,
        search: query.search,
      },
      branchId,
      allowedBranchIds,
      signal,
    )
    items.push(...page.items)
    if (!page.hasNextPage || page.items.length === 0) break
  }
  return items
}

export type RemoteHistoryOrders = {
  state: OrdersLoadState
  orders: LiveOrder[]
  reload: () => void
}

/**
 * The history tab asks for the statuses it shows - handed to the driver and
 * received - while the live board never asks for a status it does not display.
 */
export function useHistoryOrders(
  api: Api | null,
  lang: Lang,
  branchId?: string | null,
  refreshKey = 0,
  allowedBranchIds?: readonly string[] | null,
  filters: HistoryFilters = DEFAULT_HISTORY_FILTERS,
): RemoteHistoryOrders {
  const [state, setState] = useState<OrdersLoadState>(api ? 'loading' : 'ready')
  const [orders, setOrders] = useState<LiveOrder[]>([])
  const [nonce, setNonce] = useState(0)
  const allowedKey = allowedBranchIds?.join(',') ?? '*'

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    setState('loading')
    const query = historyQueryFor(filters, HISTORY_STATUS_CODES)
    loadHistoryOrders(api, query, branchId, allowedBranchIds, controller.signal)
      .then(async (items) => {
        // A server that applies the statuses filter more narrowly than it
        // documents must not leave the history empty: ask once without the
        // filter and keep every order that has left the board.
        const settled = items.length > 0
          ? items
          : (await collectOrders(api, null, branchId, allowedBranchIds, controller.signal, () => undefined))
              .filter((item) => HISTORY_STATUS_CODES.includes(item.status))
        if (controller.signal.aborted) return
        setOrders(settled.map((item) => mapLiveOrder(item, lang)))
        setState('ready')
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setOrders([])
        setState('error')
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, lang, nonce, branchId, allowedKey, refreshKey, filters])

  return { state, orders, reload: () => setNonce((value) => value + 1) }
}
