import { useEffect, useRef, useState } from 'react'
import type { Api } from './api'
import type { Lang } from './i18n'
import { mapAdminOrders, mapLiveOrder } from './orders'
import type { OrderPlacedNotificationPayload, OrderPlacedSource } from './realtime/ordersHub'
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
): RemoteOrders {
  const [state, setState] = useState<OrdersLoadState>(api ? 'loading' : 'ready')
  const [rows, setRows] = useState<OrderRow[]>([])
  const [nonce, setNonce] = useState(0)
  const loadedScopeRef = useRef<string | null>(null)

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    const scope = `${lang}:${branchId ?? 'all'}`
    if (loadedScopeRef.current !== scope) {
      setState('loading')
    }
    api
      .listOrders({ pageNumber: 1, pageSize: 20, ...(branchId ? { branchId } : {}) }, controller.signal)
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
  }, [api, lang, nonce, branchId, refreshKey])

  return { state, rows, reload: () => setNonce((value) => value + 1) }
}

export type RemoteLiveOrders = {
  state: OrdersLoadState
  orders: LiveOrder[]
  reload: () => void
}

// Fetches the restaurant-scoped order list for the live board
export function useLiveOrders(
  api: Api | null,
  lang: Lang,
  live?: OrderPlacedSource | null,
  onOrderPlaced?: (payload: OrderPlacedNotificationPayload) => void,
  branchId?: string | null,
  refreshKey = 0,
): RemoteLiveOrders {
  const [state, setState] = useState<OrdersLoadState>(api ? 'loading' : 'ready')
  const [orders, setOrders] = useState<LiveOrder[]>([])
  const [nonce, setNonce] = useState(0)
  const loadedScopeRef = useRef<string | null>(null)

  useEffect(() => {
    if (!api) return
    const controller = new AbortController()
    const scope = `${lang}:${branchId ?? 'all'}`
    if (loadedScopeRef.current !== scope) {
      setState('loading')
    }
    api
      .listOrders({ pageNumber: 1, pageSize: 100, ...(branchId ? { branchId } : {}) }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = scope
        setOrders(page.items.map((item) => mapLiveOrder(item, lang)))
        setState('ready')
      })
      .catch(() => {
        if (controller.signal.aborted) return
        loadedScopeRef.current = null
        setOrders([])
        setState('error')
      })
    return () => controller.abort()
  }, [api, lang, nonce, branchId, refreshKey])

  // A new order pushed over SignalR re-runs the list fetch so the board reflects it
  useEffect(() => {
    if (!live) return
    return live.subscribe((payload) => {
      onOrderPlaced?.(payload)
      setNonce((value) => value + 1)
    })
  }, [live, onOrderPlaced])

  return { state, orders, reload: () => setNonce((value) => value + 1) }
}
