export type OrderStatus = 'new' | 'preparing' | 'done'

export type LiveOrderStatus = 'new' | 'preparing' | 'ready' | 'outForDelivery' | 'deliveredToCustomer'

export type LiveOrderPayment = 'cash' | 'instapay' | 'wallet'

export type LiveOrderLine = {
  name: string
  extras?: string
  notes?: string
}

export type LiveOrder = {
  // Display id shown on the card; orderId is the backend id used by the API
  id: string
  orderId?: string
  statusCode?: number
  customer: string
  phone?: string
  itemCount: number
  fulfilment: 'delivery' | 'pickup'
  minutes: number
  createdAtUtc?: string
  total: number
  status: LiveOrderStatus
  payment: LiveOrderPayment
  paymentConfirmed?: boolean
  // PaymentStatus code: 0 CashDue, 1 AwaitingProof, 2 ProofSubmitted, 3 Confirmed, 4 ProofRejected, 5 RefundRequired, 6 Refunded, 7 Voided
  paymentStatus?: number
  lines: LiveOrderLine[]
}

export type OrderRow = {
  id: string
  customer: string
  items: string
  total: string
  totalValue?: number
  status: string
  time: string
}

export type StatKey = 'salesToday' | 'newOrders' | 'employees' | 'avgOrder'

export type SectionKey = 'home' | 'orders' | 'menu' | 'reports' | 'settings'

export type Profile = {
  name?: string
  phone?: string
  address?: string
}
