// 'unknown' is not a backend state: it is what the board shows for an order
// whose status code this build does not recognise, instead of hiding the order.
// 'rejected' (2) and 'cancelled' (7) are terminal: they never sit on the board,
// they are listed in history with their own label. 'unknown' means the API sent a
// code this build does not know at all; it is logged, never displayed.
export type LiveOrderStatus =
  | 'new'
  | 'preparing'
  | 'ready'
  | 'outForDelivery'
  | 'deliveredToCustomer'
  | 'rejected'
  | 'cancelled'
  | 'unknown'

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
  /** The status exactly as the API sent it, kept so an unknown one can be reported. */
  statusRaw?: number | string | null
  /** True when the order carries no branch, or a branch outside the viewer's list. */
  branchUnscoped?: boolean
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
  /** The same status vocabulary the board and history use, never a collapsed one. */
  status: LiveOrderStatus
  time: string
}

export type StatKey = 'salesToday' | 'newOrders' | 'employees' | 'avgOrder'

export type SectionKey = 'home' | 'orders' | 'menu' | 'reports' | 'settings'

export type Profile = {
  name?: string
  phone?: string
  address?: string
}
