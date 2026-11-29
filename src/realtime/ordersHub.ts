import { useEffect, useState } from 'react'
import * as signalR from '@microsoft/signalr'

// Payload of the server-to-client "OrderPlaced" event pushed by the tenant // hub
export type OrderPlacedNotificationPayload = {
  eventId: string
  orderId: string
  orderNumber: string
  branchId: string
  customerName: string
  fulfilmentType: number
  itemCount: number
  total: number
  placedAtUtc: string
  status: string
}

// Minimal subscription surface consumed by the orders board
export type OrderPlacedSource = {
  subscribe: (handler: (payload: OrderPlacedNotificationPayload) => void) => () => void
}

// In-memory bus between the hub connection (producer) and the board // (consumer)
export function createOrderPlacedSource(): OrderPlacedSource & {
  emit: (payload: OrderPlacedNotificationPayload) => void
} {
  const handlers = new Set<(payload: OrderPlacedNotificationPayload) => void>()
  return {
    subscribe: (handler) => {
      handlers.add(handler)
      return () => {
        handlers.delete(handler)
      }
    },
    emit: (payload) => {
      for (const handler of handlers) handler(payload)
    },
  }
}

// Builds the hub connection
export function createOrdersHub(
  baseUrl: string,
  getAccessToken: () => string | undefined,
  onOrderPlaced: (payload: OrderPlacedNotificationPayload) => void,
  handlers: OrdersHubHandlers = {},
): signalR.HubConnection {
  const connection = new signalR.HubConnectionBuilder()
    .withUrl(`${baseUrl.replace(/\/+$/, '')}/hubs/orders`, {
      accessTokenFactory: () => getAccessToken() ?? '',
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.Warning)
    .build()
  connection.on('OrderPlaced', onOrderPlaced)
  if (handlers.onPaymentProof) connection.on('OrderPaymentProofSubmitted', handlers.onPaymentProof)
  if (handlers.onAlertResolved) connection.on('OrderAlertResolved', handlers.onAlertResolved)
  if (handlers.onStateChange || handlers.onReconnected) {
    connection.onreconnecting(() => handlers.onStateChange?.('reconnecting'))
    connection.onreconnected(() => {
      handlers.onStateChange?.('live')
      handlers.onReconnected?.()
    })
    connection.onclose(() => handlers.onStateChange?.('offline'))
  }
  return connection
}

// Payment proof event (section 4.3) and the resolution signal (4.4)
export type OrderPaymentProofPayload = {
  notificationId?: string
  eventId: string
  orderId: string
  orderNumber?: string
  displayOrderNumber?: string
  branchId?: string
  branchNameAr?: string
  branchNameEn?: string
  customerName?: string
  fulfilmentType?: string | number
  distinctItemsCount?: number
  totalItemsQuantity?: number
  total?: number
  currency?: string
  paymentMethod?: string
  requiresPaymentProof?: boolean
  submittedAtUtc?: string
  submittedAtLocal?: string
}

export type OrderAlertResolvedPayload = {
  eventId: string
  orderId: string
  orderNumber?: string
  branchId?: string
  resolution: 'Accepted' | 'Rejected' | 'PaymentProofConfirmed' | 'PaymentProofRejected' | string
  resolvedByStaffId?: string
  resolvedAtUtc?: string
}

export type OrdersHubHandlers = {
  onPaymentProof?: (payload: OrderPaymentProofPayload) => void
  onAlertResolved?: (payload: OrderAlertResolvedPayload) => void
  // 'live' once connected, 'reconnecting' while SignalR retries
  onStateChange?: (state: 'live' | 'reconnecting' | 'offline') => void
  // Fired after a dropped connection is back, so the caller can fetch what it missed
  onReconnected?: () => void
}

export type OrdersHubConfig = {
  baseUrl: string
  getAccessToken: () => string | undefined
}

// Opens the hub connection while the caller (the orders board) is mounted
export function useOrdersHub(config: OrdersHubConfig | null): OrderPlacedSource | null {
  const [source] = useState(() => createOrderPlacedSource())
  useEffect(() => {
    if (!config) return
    const connection = createOrdersHub(config.baseUrl, config.getAccessToken, source.emit)
    void connection.start().catch(() => {})
    return () => {
      void connection.stop()
    }
  }, [config, source])
  return config ? source : null
}
