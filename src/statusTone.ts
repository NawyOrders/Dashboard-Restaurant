import type { LiveOrderStatus } from './types'

// One source of truth for how an order status is coloured, anywhere in the app:
// the board columns, the history badge, and any dot or chip. Nothing else may
// hard-code a status colour, so a rejected order cannot drift back to green.
//
// Green (mint) is reserved for the positive end states: Ready, and the received
// ends of the flow (Closed / Completed pickup). Rejected (2) and Cancelled by
// restaurant (7) use the fixed error red from the --c-error-* palette, never a
// tenant theme colour and never the success mint.
export type StatusStyle = {
  /** Small status dot, e.g. the column header dot. */
  dot: string
  /** Surface tint behind a card or column body. */
  surface: string
  /** The status badge / chip. */
  badge: string
}

const POSITIVE: StatusStyle = {
  dot: 'bg-mint-600',
  surface: 'bg-white/90',
  badge: 'bg-mint-100 text-[#176B4B]',
}

const NEGATIVE: StatusStyle = {
  dot: 'bg-error-600',
  surface: 'bg-error-50/40',
  badge: 'bg-error-50 text-error-700 ring-1 ring-error-200',
}

const NEUTRAL: StatusStyle = {
  dot: 'bg-stone-400',
  surface: 'bg-cream-50/70',
  badge: 'bg-cream-100 text-ink-500',
}

export const STATUS_STYLE: Record<LiveOrderStatus, StatusStyle> = {
  // A new order needs attention, but it is not a warning and not a fault. The
  // brand palette belongs to the tenant and turns red on a red-branded tenant,
  // so new orders wear their own fixed blue instead.
  new: { dot: 'bg-sky-500', surface: 'bg-white/90', badge: 'bg-sky-50 text-sky-800' },
  preparing: { dot: 'bg-gold-500', surface: 'bg-white/90', badge: 'bg-gold-50 text-gold-800' },
  ready: POSITIVE,
  // Handed to the driver is a normal step in the flow, not a warning and not a
  // fault. It used to borrow the brand palette, which on a red-branded tenant
  // read as an error next to a rejected order. Neutral stone never does.
  outForDelivery: { dot: 'bg-stone-500', surface: 'bg-white/90', badge: 'bg-stone-100 text-ink-700' },
  // Received: Closed (8) and Completed pickup (6). A positive end state.
  deliveredToCustomer: POSITIVE,
  // The order ended without being delivered: always the fixed error red.
  rejected: NEGATIVE,
  cancelled: NEGATIVE,
  // A code this build does not know. Treated as a fault, never as success.
  unknown: NEGATIVE,
}

function styleFor(status: LiveOrderStatus | undefined | null): StatusStyle {
  if (!status) return NEUTRAL
  return STATUS_STYLE[status] ?? NEUTRAL
}

export function statusBadgeClass(status: LiveOrderStatus | undefined | null): string {
  return styleFor(status).badge
}

export function statusDotClass(status: LiveOrderStatus | undefined | null): string {
  return styleFor(status).dot
}

export function statusSurfaceClass(status: LiveOrderStatus | undefined | null): string {
  return styleFor(status).surface
}
