import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, type AdminOrderDetails, type Api } from '../api'
import { can, PERMISSIONS } from '../authz'
import { useOptionalBranchScope } from '../branches/BranchScopeProvider'
import { OrdersHistoryTable } from '../components/OrdersHistoryTable'
import { PaymentReviewDrawer } from '../components/PaymentReviewDrawer'
import { ReasonDialog } from '../components/ReasonDialog'
import { CancelDialog } from '../components/CancelDialog'
import type { Lang, T } from '../i18n'
import type { Presence } from '../notifications/usePresence'
import type { LiveOrder, LiveOrderPayment, LiveOrderStatus } from '../types'
import { formatOrderAge, formatOrderTotal, mapLiveOrderStatus, transitionCodeFor } from '../orders'
import { useStatusStyle } from '../useStatusStyle'
import { describeLoadError } from '../loadError'
import { countNoun } from '../plural'
import { useOrdersHub, type OrdersHubConfig, type OrderPlacedNotificationPayload } from '../realtime/ordersHub'
import { useHistoryOrders, useLiveOrders } from '../useOrders'
import {
  BanknoteIcon,
  BellIcon,
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  CreditCardIcon,
  SpinnerIcon,
  WalletIcon,
} from '../icons'

export type OrdersPageProps = {
  t: T
  lang: Lang
  api: Api
  onToast: (message: string, kind?: 'success' | 'error') => void
  // SignalR hub settings for live "OrderPlaced" events; null in mock mode.
  ordersHub?: OrdersHubConfig | null
  // Hours-aware status badge; falls back to a plain connected badge when absent
  presence?: Presence
  // Permission keys from the signed-in session (API reference section 5)
  permissions?: readonly string[]
  // Called after any successful order mutation (accept, reject, status // transition
  onOrdersChanged?: () => void
  refreshKey?: number
}

function transitionErrorText(caught: unknown, t: T, _lang: Lang): string {
  if (caught instanceof ApiError) {
    if (caught.code === 'conflict') return t.liveOrders.transitionConflict
    if (caught.code === 'forbidden' || caught.code === 'unauthorized') return t.liveOrders.transitionForbidden
    if (caught.code === 'notFound') return t.liveOrders.transitionMissing
    // These say different things, because they leave the order in different
    // places: a timeout or a dropped connection may or may not have been
    // applied, while a rejection means the server refused it.
    if (caught.code === 'timeout') return t.liveOrders.transitionTimeout
    if (caught.code === 'network') return t.liveOrders.transitionNetwork
    if (caught.code === 'validation') return t.liveOrders.transitionInvalid
    if (caught.code === 'rateLimited') return t.liveOrders.transitionBusy
    if (caught.code === 'service') return t.liveOrders.transitionServerError
  }
  return t.liveOrders.transitionError
}

// A failure that does not prove the server refused the change: the request may
// have been applied and the answer lost. Only these are worth re-reading the
// order for.
const AMBIGUOUS_FAILURES = new Set(['timeout', 'network', 'service', 'rateLimited'])

// A rejection fails for reasons a transition does not: the order may already
// have been accepted or rejected, and the answer to "why did nothing happen"
// has to say so.
function rejectionErrorText(caught: unknown, t: T): string {
  if (caught instanceof ApiError) {
    if (caught.code === 'validation' || caught.code === 'conflict') return t.liveOrders.rejectNoLongerAllowed
    if (caught.code === 'notFound') return t.liveOrders.transitionMissing
    if (caught.code === 'forbidden' || caught.code === 'unauthorized') return t.liveOrders.transitionForbidden
    if (caught.code === 'network') return t.liveOrders.rejectNetwork
    if (caught.code === 'timeout') return t.liveOrders.rejectTimeout
  }
  return t.liveOrders.rejectServerError
}

// A cancel fails for its own reasons, and each one has its own sentence.
function cancelErrorText(caught: unknown, t: T): string {
  if (caught instanceof ApiError) {
    if (caught.code === 'validation' || caught.code === 'conflict') return t.liveOrders.cancelNoLongerAllowed
    if (caught.code === 'notFound') return t.liveOrders.transitionMissing
    if (caught.code === 'forbidden' || caught.code === 'unauthorized') return t.liveOrders.transitionForbidden
    if (caught.code === 'network') return t.liveOrders.cancelNetwork
    if (caught.code === 'timeout') return t.liveOrders.cancelTimeout
  }
  return t.liveOrders.cancelServerError
}

// The live board stops at the driver handover. A received order is history.
const COLUMNS: LiveOrderStatus[] = ['new', 'preparing', 'ready', 'outForDelivery']

const PRIMARY_BUTTON = 'inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200'
const OUTLINE_BUTTON = 'inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-error-200 bg-error-50 px-3.5 text-xs font-bold text-error-700 transition-colors hover:border-error-300 hover:bg-error-100 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-error-200'
const GOLD_BUTTON = 'inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-3.5 text-xs font-bold text-on-gold transition-colors hover:bg-gold-500 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-200'
const MINT_BUTTON = 'inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl bg-mint-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#178257] disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-100'

function PaymentIcon({ method, className }: { method: LiveOrderPayment; className?: string }) {
  if (method === 'cash') return <BanknoteIcon className={className} />
  if (method === 'instapay') return <CreditCardIcon className={className} />
  return <WalletIcon className={className} />
}

export default function OrdersPage({ t, lang, api, onToast, ordersHub = null, presence, permissions = [], onOrdersChanged, refreshKey = 0 }: OrdersPageProps) {
  const canAccept = can(permissions, PERMISSIONS.ordersAccept)
  const canReject = can(permissions, PERMISSIONS.ordersReject)
  const canCancel = can(permissions, PERMISSIONS.ordersCancel)
  const canUpdateStatus = can(permissions, PERMISSIONS.ordersStatusUpdate)
  const canViewReceipt = can(permissions, PERMISSIONS.paymentsView)
  const canConfirmProof = can(permissions, PERMISSIONS.paymentsProofConfirm)
  const canRejectProof = can(permissions, PERMISSIONS.paymentsProofReject)
  const orderPlaced = useOrdersHub(ordersHub)
  const branchScope = useOptionalBranchScope()
  const branchId = branchScope?.selectedBranchId ?? null
  const allowedBranchIds = branchScope?.allowedBranchIds ?? null
  const announceOrderPlaced = useCallback(
    (payload: OrderPlacedNotificationPayload) => {
      onToast(`${t.liveOrders.newOrder} · ${payload.orderNumber}`)
      // A new order raises the sidebar badge too.
      onOrdersChanged?.()
    },
    [onToast, onOrdersChanged, t],
  )
  const remoteLive = useLiveOrders(
    api,
    lang,
    orderPlaced,
    announceOrderPlaced,
    branchId,
    refreshKey,
    allowedBranchIds,
  )
  const { state, orders: remoteOrders, reload } = remoteLive
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  const [rejected, setRejected] = useState<string[]>([])
  // A rejected order leaves the board but must not vanish: it goes straight to
  // history with its red state, before the next fetch catches up.
  const [rejectedOrders, setRejectedOrders] = useState<LiveOrder[]>([])
  // Cancelled orders leave the board the same way a rejection does.
  const [cancelled, setCancelled] = useState<string[]>([])
  const [cancelledOrders, setCancelledOrders] = useState<LiveOrder[]>([])
  const [cancelRequest, setCancelRequest] = useState<LiveOrder | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [paymentOverrides, setPaymentOverrides] = useState<Record<string, number>>({})
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'live' | 'history'>('live')
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null)
  const [loadingDrawerDetail, setLoadingDrawerDetail] = useState(false)
  const [drawerError, setDrawerError] = useState<string | null>(null)

  // Rejected (2), cancelled (7) and closed (8) orders leave the board.
  const [details, setDetails] = useState<Record<string, AdminOrderDetails>>({})
  const detailsRef = useRef(details)
  detailsRef.current = details

  // Fetch line items and phone details for incoming orders in the New column.
  useEffect(() => {
    const fresh = remoteOrders.filter((order) => order.statusCode === 0 && order.orderId)
    if (!fresh.length) return
    const controller = new AbortController()
    for (const order of fresh) {
      api
        .getOrderDetails(order.orderId ?? order.id, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return
          setDetails((current) => ({ ...current, [order.id]: result }))
        })
        .catch(() => {
          // Keep the list data when the details call fails.
        })
    }
    return () => controller.abort()
  }, [api, remoteOrders])

  // Lazily enrich delivered orders with items and phone when viewing the History tab.
  useEffect(() => {
    if (tab !== 'history') return
    const missing = remoteOrders
      .filter((order) => {
        const statusCode = overrides[order.id] ?? order.statusCode ?? 0
        const status = mapLiveOrderStatus(statusCode)
        return (
          (status === 'outForDelivery' || status === 'deliveredToCustomer') &&
          Boolean(order.orderId) &&
          !detailsRef.current[order.id]
        )
      })
      .slice(0, 40)
    if (!missing.length) return
    const controller = new AbortController()
    for (const order of missing) {
      api
        .getOrderDetails(order.orderId ?? order.id, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return
          setDetails((current) => ({ ...current, [order.id]: result }))
        })
        .catch(() => {
          // Keep summary data when detail fetch fails.
        })
    }
    return () => controller.abort()
  }, [api, remoteOrders, overrides, tab])

  // Rejected (2), cancelled (7) and closed (8) orders leave the board.
  const orders = useMemo(
    () =>
      remoteOrders.flatMap((order) => {
        const statusCode = overrides[order.id] ?? order.statusCode ?? 0
        // An unknown status keeps the order on the board, flagged, instead of
        // deleting it. Only an explicit rejection in this session removes one.
        const status = mapLiveOrderStatus(statusCode) ?? 'unknown'
        if (rejected.includes(order.id) || cancelled.includes(order.id)) return []
        const detail = details[order.id]
        const paymentStatus = paymentOverrides[order.id] ?? detail?.payment?.paymentStatus ?? order.paymentStatus
        const base = { ...order, statusCode, status, paymentStatus, paymentConfirmed: paymentStatus === 3 }
        if (!detail) return [base]
        // A detail payload that arrives without its items must not blank the
        // board: an order whose lines were cleared is legal, and the card keeps
        // its summary count and no lines.
        const detailItems = detail.items ?? []
        return [{
          ...base,
          customer: detail.customerName?.trim() || order.customer,
          phone: detail.contactPhone ?? undefined,
          itemCount: detailItems.reduce((sum, item) => sum + item.quantity, 0),
          lines: detailItems.map((item) => ({
            name: item.sizeName ? `${item.itemName} (${item.sizeName})` : item.itemName,
            extras: `×${item.quantity}`,
          })),
          paymentConfirmed:
            paymentStatus === 3 || (paymentOverrides[order.id] === undefined && detail.payment?.paymentStatus === 3),
        }]
      }),
    [remoteOrders, overrides, rejected, cancelled, paymentOverrides, details],
  )

  // Count from the merged board (optimistic overrides included) so the // subtitle drops
  const styleFor = useStatusStyle()

  const grouped = useMemo(() => {
    const groups: Record<LiveOrderStatus, LiveOrder[]> = {
      new: [],
      preparing: [],
      ready: [],
      outForDelivery: [],
      deliveredToCustomer: [],
      rejected: [],
      cancelled: [],
      unknown: [],
    }
    for (const order of orders) groups[order.status].push(order)
    return groups
  }, [orders])

  // The number beside the live tab is a to-do, not a tally: it counts the orders
  // nobody has touched yet, the same ones the New column holds. When it reads
  // zero there is nothing new to look at.
  const newCount = grouped.new.length

  // The board has exactly four columns and no others. An order whose status this
  // build does not know gets no column: it is counted in the warning line and its
  // raw code goes to the console, so it is reported without inventing UI for it.
  const unknownStatuses = useMemo(() => {
    const raw = grouped.unknown.map((order) => String(order.statusRaw ?? '—'))
    return [...new Set(raw)].sort()
  }, [grouped])
  const unscopedOrders = useMemo(() => orders.filter((order) => order.branchUnscoped), [orders])

  // Say it out loud too: a status we do not know is a backend contract we have
  // not caught up with, and the console is where the next developer looks.
  useEffect(() => {
    if (unknownStatuses.length === 0) return
    console.warn('[orders] unknown order status codes from the API:', unknownStatuses.join(', '))
  }, [unknownStatuses])


  // The history tab has its own fetch, because it shows statuses the board does
  // not ask for any more: handed to the driver and received by the customer.
  const remoteHistory = useHistoryOrders(api, lang, branchId, refreshKey, allowedBranchIds)
  const historyOrders = useMemo(() => {
    const seen = new Set<string>()
    const rows: LiveOrder[] = []
    for (const order of remoteHistory.orders) {
      const statusCode = overrides[order.id] ?? order.statusCode ?? 0
      const status = mapLiveOrderStatus(statusCode)
      // A received order is history, not a board card; a rejected one is gone.
      if (!status || status === 'new' || status === 'preparing' || status === 'ready' || status === 'unknown') continue
      // A rejection is a history state (Rejected, 2), so it belongs in this
      // list: the order leaves the board, not the product.
      if (seen.has(order.id)) continue
      seen.add(order.id)
      rows.push({ ...order, statusCode, status })
    }
    // An order this session just marked received is in history straight away,
    // even before the history fetch comes back with it.
    for (const order of [...rejectedOrders, ...cancelledOrders]) {
      if (seen.has(order.id)) continue
      seen.add(order.id)
      rows.push(order)
    }
    for (const order of grouped.outForDelivery) {
      if (rejected.includes(order.id) || seen.has(order.id)) continue
      seen.add(order.id)
      rows.push(order)
    }
    return rows
  }, [remoteHistory.orders, overrides, rejected, rejectedOrders, cancelledOrders, grouped])

  // A rejection needs a reason, so it opens a dialog instead of a browser prompt.
  const [reasonRequest, setReasonRequest] = useState<{ kind: 'order' | 'proof'; order: LiveOrder } | null>(null)
  // What the server said about the last attempt, shown in the dialog so the
  // typed reason is not thrown away by a failed request.
  const [rejectError, setRejectError] = useState<string | null>(null)

  // One mutation per order at a time, tracked outside React state so a second
  // tap in the same frame cannot send a second request and race the first.
  const inFlightRef = useRef<Set<string>>(new Set())

  const run = async (
    order: LiveOrder,
    action: () => Promise<void>,
    apply: () => void,
    toast: string,
    targetCode?: number,
  ): Promise<boolean> => {
    if (inFlightRef.current.has(order.id)) return false
    inFlightRef.current.add(order.id)
    setError(null)
    setPending((current) => ({ ...current, [order.id]: true }))
    try {
      await action()
      apply()
      onOrdersChanged?.()
      onToast(toast)
      return true
    } catch (caught) {
      // The mutation is never tied to the board's refresh controller, so a
      // refetch landing mid-flight cannot cancel it. What can still happen is a
      // lost answer: the change landed on the server and the reply did not.
      if (targetCode != null && caught instanceof ApiError && AMBIGUOUS_FAILURES.has(caught.code) && order.orderId) {
        const settled = await readBackTransition(order.orderId, targetCode)
        if (settled === 'applied') {
          apply()
          onOrdersChanged?.()
          onToast(toast)
          return true
        }
        // Not applied, or we could not tell: refresh so the board shows the
        // server's own state, then say what actually happened.
        onOrdersChanged?.()
      }
      // Say what the server said. A rejected transition and a permission problem
      // are not the same thing, and the generic line hides both.
      setError(transitionErrorText(caught, t, lang))
      return false
    } finally {
      inFlightRef.current.delete(order.id)
      setPending((current) => {
        const updated = { ...current }
        delete updated[order.id]
        return updated
      })
    }
  }

  // Did the change land even though the answer did not? Ask the server for the
  // order's own status instead of guessing.
  const readBackTransition = async (orderId: string, targetCode: number): Promise<'applied' | 'not-applied' | 'unknown'> => {
    try {
      const fresh = await api.getOrderDetails(orderId)
      return fresh.status === targetCode ? 'applied' : 'not-applied'
    } catch {
      return 'unknown'
    }
  }

  const accept = (order: LiveOrder) =>
    run(
      order,
      () => api.acceptOrder(order.orderId ?? order.id),
      () => setOverrides((current) => ({ ...current, [order.id]: 1 })),
      t.liveOrders.moved,
      1,
    )

  // The API requires a non-empty rejection reason, collected by the dialog.
  const reject = (order: LiveOrder) => {
    setRejectError(null)
    setReasonRequest({ kind: 'order', order })
  }

  const submitRejection = async (reason: string) => {
    const request = reasonRequest
    if (!request) return
    const order = request.order
    const id = order.orderId ?? order.id
    setRejectError(null)
    setPending((current) => ({ ...current, [order.id]: true }))
    try {
      if (request.kind === 'order') {
        await api.rejectOrder(id, reason)
        setRejected((current) => [...current, order.id])
        setRejectedOrders((current) => [...current, { ...order, status: 'rejected', statusCode: 2 }])
        setReviewOrderId((current) => (current === order.id ? null : current))
        onOrdersChanged?.()
        onToast(t.liveOrders.rejected)
      } else {
        await api.rejectPaymentProof(id, reason)
        setPaymentOverrides((current) => ({ ...current, [order.id]: 4 }))
        onOrdersChanged?.()
        onToast(t.liveOrders.proofRejectedToast)
        setReviewOrderId((current) => (current === order.id ? null : current))
      }
      setReasonRequest(null)
    } catch (caught) {
      // Keep the dialog and the typed reason: a retry should not start over.
      setRejectError(rejectionErrorText(caught, t))
    } finally {
      setPending((current) => {
        const updated = { ...current }
        delete updated[order.id]
        return updated
      })
    }
  }

  const openCancel = (order: LiveOrder) => {
    setCancelError(null)
    setCancelRequest(order)
  }

  const submitCancel = async (reason: string) => {
    const order = cancelRequest
    if (!order) return
    const id = order.orderId ?? order.id
    setCancelError(null)
    setPending((current) => ({ ...current, [order.id]: true }))
    try {
      await api.cancelOrder(id, reason)
      setCancelled((current) => [...current, order.id])
      setCancelledOrders((current) => [...current, { ...order, status: 'cancelled', statusCode: 7 }])
      setReviewOrderId((current) => (current === order.id ? null : current))
      setCancelRequest(null)
      onOrdersChanged?.()
      onToast(t.liveOrders.cancelDone)
    } catch (caught) {
      setCancelError(cancelErrorText(caught, t))
    } finally {
      setPending((current) => {
        const updated = { ...current }
        delete updated[order.id]
        return updated
      })
    }
  }

  const reviewOrder = useMemo(
    () => (reviewOrderId ? orders.find((order) => order.id === reviewOrderId) ?? null : null),
    [orders, reviewOrderId],
  )
  const reviewOrderBackendId = reviewOrder?.orderId ?? reviewOrder?.id ?? null

  // Re-fetch details when the drawer opens so short-lived presigned proof URLs are fresh.
  useEffect(() => {
    if (!reviewOrderId || !reviewOrderBackendId) {
      setLoadingDrawerDetail(false)
      return
    }
    const controller = new AbortController()
    setLoadingDrawerDetail(true)
    api
      .getOrderDetails(reviewOrderBackendId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setDetails((current) => ({ ...current, [reviewOrderId]: result }))
      })
      .catch(() => {
        // Keep any previously loaded details when refresh fails.
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDrawerDetail(false)
      })
    return () => controller.abort()
  }, [api, reviewOrderId, reviewOrderBackendId])

  const refreshDrawerDetails = useCallback(() => {
    if (!reviewOrderId || !reviewOrderBackendId) return
    setDrawerError(null)
    setLoadingDrawerDetail(true)
    api
      .getOrderDetails(reviewOrderBackendId)
      .then((result) => {
        setDetails((current) => ({ ...current, [reviewOrderId]: result }))
      })
      .catch(() => {
        setDrawerError(t.liveOrders.loadError)
      })
      .finally(() => {
        setLoadingDrawerDetail(false)
      })
  }, [api, reviewOrderBackendId, reviewOrderId, t.liveOrders.loadError])

  const openReviewDrawer = (order: LiveOrder) => {
    setDrawerError(null)
    setReviewOrderId(order.id)
  }

  const confirmReceiptFromDrawer = async (order: LiveOrder) => {
    const id = order.orderId ?? order.id
    const needsConfirm = !order.paymentConfirmed && order.payment !== 'cash'
    if (needsConfirm && !canConfirmProof && !canAccept) return

    setDrawerError(null)
    setPending((current) => ({ ...current, [order.id]: true }))
    let confirmedNow = false
    try {
      if (needsConfirm && canConfirmProof) {
        await api.confirmPayment(id)
        setPaymentOverrides((current) => ({ ...current, [order.id]: 3 }))
        confirmedNow = true
      }
      if (canAccept && (order.statusCode ?? 0) === 0) {
        await api.acceptOrder(id)
        setOverrides((current) => ({ ...current, [order.id]: 1 }))
      }
      onOrdersChanged?.()
      onToast(canAccept ? t.liveOrders.moved : t.liveOrders.paymentConfirmedToast)
      setReviewOrderId(null)
    } catch (err) {
      if (confirmedNow) onOrdersChanged?.()
      if (
        err instanceof ApiError &&
        (Boolean(err.fieldErrors['Payment.NotInSubmittableState']) ||
          (err.code === 'validation' && !confirmedNow && !order.paymentConfirmed && order.paymentStatus !== 2))
      ) {
        setDrawerError(t.liveOrders.proofNotReadyError)
      } else if (
        err instanceof ApiError &&
        (Boolean(err.fieldErrors['Order.PaymentVerificationRequired']) ||
          (err.code === 'conflict' && !confirmedNow && !order.paymentConfirmed))
      ) {
        setDrawerError(t.liveOrders.paymentRequiredError)
      } else {
        setDrawerError(t.liveOrders.transitionError)
      }
    } finally {
      setPending((current) => {
        const updated = { ...current }
        delete updated[order.id]
        return updated
      })
    }
  }

  const rejectProofFromDrawer = (order: LiveOrder) => {
    setRejectError(null)
    setReasonRequest({ kind: 'proof', order })
  }

  const markRefundedFromDrawer = async (order: LiveOrder) => {
    setDrawerError(null)
    setPending((current) => ({ ...current, [order.id]: true }))
    try {
      await api.markPaymentRefunded(order.orderId ?? order.id)
      setPaymentOverrides((current) => ({ ...current, [order.id]: 6 }))
      onOrdersChanged?.()
      onToast(t.liveOrders.refundedToast)
    } catch {
      setDrawerError(t.liveOrders.transitionError)
    } finally {
      setPending((current) => {
        const updated = { ...current }
        delete updated[order.id]
        return updated
      })
    }
  }

  const receipt = async (order: LiveOrder) => {
    if (!order.orderId) {
      onToast(t.liveOrders.receiptHint)
      return
    }
    try {
      const html = await api.getOrderReceiptHtml(order.orderId)
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
      window.open(url, '_blank', 'noopener')
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      onToast(t.liveOrders.receiptHint)
    }
  }

  const advance = (order: LiveOrder): Promise<boolean> => {
    const next = transitionCodeFor(overrides[order.id] ?? order.statusCode ?? 0, order.fulfilment)
    if (next == null) return Promise.resolve(false)
    return run(
      order,
      () => api.transitionOrderStatus(order.orderId ?? order.id, next),
      () => setOverrides((current) => ({ ...current, [order.id]: next })),
      t.liveOrders.moved,
      next,
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold leading-snug tracking-tight text-ink-900 sm:text-[1.625rem]">{t.liveOrders.title}</h1>
            {presence ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                  presence.tone === 'live'
                    ? 'bg-mint-100 text-[#176B4B]'
                    : presence.tone === 'warn'
                      ? 'bg-gold-50 text-gold-800'
                      : 'bg-cream-50 text-ink-500'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${presence.tone === 'live' ? 'bg-mint-600' : presence.tone === 'warn' ? 'bg-gold-500' : 'bg-stone-400'}`}
                  aria-hidden="true"
                />
                {presence.label}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label={t.liveOrders.title}
        className="mb-5 inline-flex items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-card"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'live'}
          onClick={() => setTab('live')}
          className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
            tab === 'live'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-ink-500 hover:bg-cream-50 hover:text-ink-900'
          }`}
        >
          <span>{t.liveOrders.tabLive}</span>
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums ${
              tab === 'live' ? 'bg-white/20 text-white' : 'bg-cream-100 text-ink-700'
            }`}
          >
            {newCount}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'history'}
          onClick={() => setTab('history')}
          className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
            tab === 'history'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-ink-500 hover:bg-cream-50 hover:text-ink-900'
          }`}
        >
          <span>{t.liveOrders.tabHistory}</span>
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums ${
              tab === 'history' ? 'bg-white/20 text-white' : 'bg-cream-100 text-ink-700'
            }`}
          >
            {historyOrders.length}
          </span>
        </button>
      </div>

      {state === 'loading' && (
        <div role="status" aria-live="polite" className="mb-4 flex items-center gap-2.5 rounded-xl border border-line bg-cream-50/60 px-4 py-3 text-sm font-semibold text-ink-500">
          <SpinnerIcon className="h-4 w-4 animate-spin text-brand-600" />
          {t.dashboard.loadingPage}
        </div>
      )}

      {remoteLive.hiddenBranchCount > 0 && (
        <div role="status" className="mb-4 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-semibold text-gold-800">
          <bdi className="font-bold">{remoteLive.hiddenBranchCount}</bdi> {t.liveOrders.hiddenBranchOrders}
        </div>
      )}

      {unscopedOrders.length > 0 && (
        <div role="status" className="mb-4 rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-semibold text-gold-800">
          {t.liveOrders.unknownBranchWarning} {unscopedOrders.length}
        </div>
      )}

      {state === 'error' && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-semibold text-error-700">
          <span>{describeLoadError(remoteLive.error, lang)}</span>
          <button type="button" onClick={reload} className="rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
            {t.actions.retry}
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-semibold text-error-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label={t.actions.close} className="grid h-9 w-9 place-items-center rounded-lg bg-error-100 text-error-700 transition-colors hover:bg-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {tab === 'live' ? (
        <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-3 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {COLUMNS.map((status) => {
            const style = styleFor(status)
            const items = grouped[status]
            return (
              <section
                key={status}
                aria-label={t.liveOrders.columns[status]}
                className={`min-w-[280px] shrink-0 rounded-2xl border border-line p-3.5 shadow-card lg:min-w-0 ${style.surface}`}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
                    <h2 className="text-[13.5px] font-bold text-ink-900">{t.liveOrders.columns[status]}</h2>
                  </div>
                  <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums ${style.badge}`}>
                    {items.length}
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {items.map((order) =>
                    status === 'new' ? (
                      <DetailedOrderCard
                        key={order.id}
                        order={order}
                        t={t}
                        lang={lang}
                        isPending={Boolean(pending[order.id])}
                        canAccept={canAccept}
                        canReject={canReject}

                        canViewReceipt={canViewReceipt}
                        canReviewPayment={canAccept || canConfirmProof || canRejectProof}
                        onOpenDetails={() => openReviewDrawer(order)}
                        onReviewPayment={() => openReviewDrawer(order)}
                        onAccept={() => void accept(order)}
                        onReject={() => reject(order)}
                        onReceipt={() => void receipt(order)}
                      />
                    ) : (
                      <CompactOrderCard
                        key={order.id}
                        order={order}
                        t={t}
                        lang={lang}
                        isPending={Boolean(pending[order.id])}
                        canAdvance={canUpdateStatus}
                        canCancel={canCancel}
                        onCancel={() => openCancel(order)}
                        onOpenDetails={() => openReviewDrawer(order)}
                        onAdvance={() => void advance(order)}
                      />
                    ),
                  )}
                  {/* An empty column during the first load is not an empty column:
                      it is a column nobody has heard back about yet. */}
                  {items.length === 0 && state === 'loading' && (
                    <p role="status" className="rounded-xl border border-dashed border-line bg-white/60 p-4 text-center text-xs font-semibold text-stone-500">
                      {t.dashboard.loadingPage}
                    </p>
                  )}
                  {items.length === 0 && state !== 'loading' && (
                    <p className="rounded-xl border border-dashed border-line bg-white/60 p-4 text-center text-xs font-semibold text-stone-500">
                      {t.liveOrders.empty}
                    </p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <OrdersHistoryTable
          orders={historyOrders}
          t={t}
          lang={lang}
          onToast={onToast}
          onSelectOrder={openReviewDrawer}
        />
      )}

      <ReasonDialog
        open={reasonRequest !== null}
        title={reasonRequest?.kind === 'proof' ? t.liveOrders.rejectProofTitle : t.liveOrders.rejectOrderTitle}
        label={reasonRequest?.kind === 'proof' ? t.liveOrders.proofReasonPrompt : t.liveOrders.rejectReasonPrompt}
        confirmLabel={reasonRequest?.kind === 'proof' ? t.liveOrders.rejectProof : t.liveOrders.reject}
        cancelLabel={t.actions.cancel}
        closeLabel={t.actions.close}
        requiredMessage={t.liveOrders.reasonRequired}
        tooLongMessage={t.liveOrders.reasonTooLong}
        maxLength={1000}
        busy={reasonRequest ? Boolean(pending[reasonRequest.order.id]) : false}
        serverError={rejectError}
        onCancel={() => {
          setReasonRequest(null)
          setRejectError(null)
        }}
        onConfirm={submitRejection}
      />

      <CancelDialog
        open={cancelRequest !== null}
        title={t.liveOrders.cancelTitle}
        reasonLabel={t.liveOrders.cancelReasonLabel}
        requiredMessage={t.liveOrders.cancelReasonRequired}
        noteLabel={t.liveOrders.cancelNoteLabel}
        noteHint={t.liveOrders.cancelNoteHint}
        reasons={t.liveOrders.cancelReasons}
        order={cancelRequest ? `${cancelRequest.id} · ${cancelRequest.customer}` : ''}
        confirmLabel={t.liveOrders.cancelConfirm}
        cancelLabel={t.actions.cancel}
        closeLabel={t.actions.close}
        busy={cancelRequest ? Boolean(pending[cancelRequest.id]) : false}
        serverError={cancelError}
        onCancel={() => {
          setCancelRequest(null)
          setCancelError(null)
        }}
        onConfirm={(reason) => void submitCancel(reason)}
      />

      <PaymentReviewDrawer
        key={reviewOrder?.id ?? 'closed'}
        open={Boolean(reviewOrder)}
        order={reviewOrder}
        detail={reviewOrder ? details[reviewOrder.id] ?? null : null}
        loadingDetail={loadingDrawerDetail}
        t={t}
        lang={lang}
        isPending={Boolean(reviewOrder && pending[reviewOrder.id])}
        error={drawerError}
        canConfirmReceipt={Boolean(
          reviewOrder &&
            (reviewOrder.paymentConfirmed
              ? canAccept
              : canConfirmProof || canAccept),
        )}
        canAcceptOrder={canAccept}
        canAdvanceOrder={canUpdateStatus}
        advanceLabel={
          reviewOrder?.status === 'preparing'
            ? reviewOrder.statusCode === 1
              ? t.liveOrders.preparing
              : t.liveOrders.markReady
            : reviewOrder?.status === 'ready'
              ? t.liveOrders.deliver
              : reviewOrder?.status === 'outForDelivery'
                ? t.liveOrders.customerReceived
                : null
        }
        canViewReceipt={canViewReceipt}
        canRejectProof={canRejectProof}
        canMarkRefunded={canConfirmProof}
        canRejectOrder={canReject}
        onClose={() => {
          setDrawerError(null)
          setReviewOrderId(null)
        }}
        onRefresh={refreshDrawerDetails}
        onConfirmReceipt={() => {
          if (reviewOrder) void confirmReceiptFromDrawer(reviewOrder)
        }}
        onAcceptOrder={() => {
          if (!reviewOrder) return
          void accept(reviewOrder).then((ok) => {
            if (ok) setReviewOrderId(null)
          })
        }}
        onAdvanceOrder={() => {
          if (!reviewOrder) return
          void advance(reviewOrder).then((ok) => {
            if (ok) setReviewOrderId(null)
          })
        }}
        onReceipt={() => {
          if (reviewOrder) void receipt(reviewOrder)
        }}
        onRejectProof={() => {
          if (reviewOrder) void rejectProofFromDrawer(reviewOrder)
        }}
        onMarkRefunded={() => {
          if (reviewOrder) void markRefundedFromDrawer(reviewOrder)
        }}
        onRejectOrder={() => {
          if (reviewOrder) reject(reviewOrder)
        }}
      />
    </div>
  )
}

function DetailedOrderCard({ order, t, lang, isPending, canAccept, canReject, canViewReceipt, canReviewPayment, onOpenDetails, onReviewPayment, onAccept, onReject, onReceipt }: {
  order: LiveOrder
  t: T
  lang: Lang
  isPending: boolean
  canAccept: boolean
  canReject: boolean
  canViewReceipt: boolean
  canReviewPayment: boolean
  onOpenDetails: () => void
  onReviewPayment: () => void
  onAccept: () => void
  onReject: () => void
  onReceipt: () => void
}) {
  const showReviewPayment = order.payment !== 'cash' && !order.paymentConfirmed
  return (
    <article className="rounded-2xl border border-brand-200 bg-white p-3.5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onOpenDetails}
          title={t.liveOrders.orderDetails}
          className="inline-flex items-center rounded-md px-1 -mx-1 text-[13px] font-bold tabular-nums text-ink-500 underline decoration-line/80 underline-offset-4 transition-colors hover:text-brand-700 hover:decoration-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
        >
          <bdi>{order.id}</bdi>
        </button>
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600" aria-hidden="true">
          <BellIcon className="h-3.5 w-3.5" />
        </span>
      </div>

      <h3 className="mt-1.5 text-[15px] font-bold leading-snug text-ink-900">{order.customer}</h3>
      {order.phone && (
        <p className="mt-0.5 text-xs text-stone-500">
          <span>{lang === 'ar' ? 'رقم العميل : ' : 'Customer Phone: '}</span>
          <bdi dir="ltr" className="tabular-nums font-medium">{order.phone}</bdi>
        </p>
      )}
      <p className="mt-1 text-xs text-stone-500">
        {countNoun(lang, 'items', order.itemCount)} · {t.liveOrders[order.fulfilment]}
      </p>

      <ul className="mt-3 flex flex-col gap-2">
        {order.lines.map((line, index) => (
          <li key={`${order.id}-${index}`} className="flex items-center gap-2 rounded-xl bg-cream-50 p-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-gold-300 to-gold-500 text-lg" aria-hidden="true">
              🍔
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-stone-700">{line.name}</span>
              {line.extras && <span className="block truncate text-[10px] text-stone-500">{line.extras}</span>}
              {line.notes && <span className="block truncate text-[10px] text-brand-600">{line.notes}</span>}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
          <ClockIcon className="h-3.5 w-3.5" />
          {t.liveOrders.since} {formatOrderAge(order.minutes, lang)}
        </span>
        <span className="text-base font-extrabold tabular-nums text-brand-600">{formatOrderTotal(order.total, lang)}</span>
      </div>

      <div className="mt-3 rounded-xl border border-line bg-white p-2.5">
        <p className="text-[11px] font-bold text-stone-500">{t.liveOrders.payment}</p>
        <p className="mt-1 inline-flex items-center gap-2 text-xs font-bold text-stone-700">
          <PaymentIcon method={order.payment} className="h-4 w-4 text-brand-600" />
          {t.liveOrders[order.payment]}
        </p>
        {order.paymentConfirmed && (
          <div className="mt-2 flex items-start gap-2 text-[11px] text-stone-600">
            <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-600" />
            <span>
              {t.liveOrders.paymentConfirmed}
              {order.payment !== 'cash' && canViewReceipt && (
                <button type="button" onClick={onReceipt} className="mt-1 block text-brand-600 underline decoration-brand-300 underline-offset-2 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200">
                  {t.liveOrders.viewReceipt}
                </button>
              )}
            </span>
          </div>
        )}
        {!order.paymentConfirmed && order.payment !== 'cash' && (
          <p className="mt-2 text-[11px] font-medium text-stone-600">
            {order.paymentStatus === 2
              ? t.liveOrders.proofSubmitted
              : order.paymentStatus === 4
                ? t.liveOrders.paymentProofRejected
                : t.liveOrders.paymentAwaitingProof}
          </p>
        )}
      </div>

      {((showReviewPayment && canReviewPayment) || (!showReviewPayment && canAccept) || canReject) && (
        <div className="mt-3 flex flex-col gap-2">
          {showReviewPayment && canReviewPayment && (
            <button type="button" onClick={onReviewPayment} disabled={isPending} className={PRIMARY_BUTTON}>
              {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
              {t.liveOrders.reviewPayment}
            </button>
          )}
          {!showReviewPayment && canAccept && (
            <button type="button" onClick={onAccept} disabled={isPending} className={PRIMARY_BUTTON}>
              {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
              {t.liveOrders.accept}
            </button>
          )}
          {canReject && (
            <button type="button" onClick={onReject} disabled={isPending} className={OUTLINE_BUTTON}>
              {t.liveOrders.reject}
            </button>
          )}

        </div>
      )}
    </article>
  )
}

function CompactOrderCard({ order, t, lang, isPending, canAdvance, canCancel, onOpenDetails, onAdvance, onCancel }: {
  order: LiveOrder
  t: T
  lang: Lang
  isPending: boolean
  canAdvance: boolean
  canCancel: boolean
  onOpenDetails: () => void
  onAdvance: () => void
  onCancel: () => void
}) {
  return (
    <article className="rounded-2xl border border-line bg-white p-3.5 shadow-card">
      <button
        type="button"
        onClick={onOpenDetails}
        title={t.liveOrders.orderDetails}
        className="inline-flex items-center rounded-md px-1 -mx-1 text-[13px] font-bold tabular-nums text-ink-500 underline decoration-line/80 underline-offset-4 transition-colors hover:text-brand-700 hover:decoration-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
      >
        <bdi>{order.id}</bdi>
      </button>
      <h3 className="mt-1.5 text-[15px] font-bold leading-snug text-ink-900">{order.customer}</h3>
      <p className="mt-0.5 text-xs text-stone-500">
        {countNoun(lang, 'items', order.itemCount)} · {t.liveOrders[order.fulfilment]}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
          <ClockIcon className="h-3.5 w-3.5" />
          {t.liveOrders.since} {formatOrderAge(order.minutes, lang)}
        </span>
        <span className="text-base font-extrabold tabular-nums text-brand-600">{formatOrderTotal(order.total, lang)}</span>
      </div>

      <div className="mt-3">
        {order.status === 'preparing' && canAdvance && (
          <button
            type="button"
            onClick={onAdvance}
            disabled={isPending}
            className={GOLD_BUTTON}
          >
            {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
            {order.statusCode === 1 ? t.liveOrders.preparing : t.liveOrders.markReady}
          </button>
        )}
        {order.status === 'ready' && canAdvance && (
          <button type="button" onClick={onAdvance} disabled={isPending} className={MINT_BUTTON}>
            {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
            {t.liveOrders.deliver}
          </button>
        )}
        {order.status === 'outForDelivery' && canAdvance && (
          <button type="button" onClick={onAdvance} disabled={isPending} className={MINT_BUTTON}>
            {isPending && <SpinnerIcon className="h-4 w-4 animate-spin" />}
            {t.liveOrders.customerReceived}
          </button>
        )}
        {/* The endpoint cancels Accepted (1), Preparing (3) and Ready (4) only.
            A button on a card that has left with the driver would open a dialog
            that can only refuse. */}
        {canCancel && [1, 3, 4].includes(order.statusCode ?? -1) && (
          <button type="button" onClick={onCancel} disabled={isPending} className={`${PRIMARY_BUTTON} mt-2`}>
            {t.liveOrders.cancelOrder}
          </button>
        )}
        {order.status === 'deliveredToCustomer' && (
          <div className="flex justify-center pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 px-4 py-1.5 text-xs font-bold text-stone-500">
              <CheckCircleIcon className="h-4 w-4 text-stone-400" />
              {t.liveOrders.receivedDone}
            </span>
          </div>
        )}
      </div>
    </article>
  )
}

