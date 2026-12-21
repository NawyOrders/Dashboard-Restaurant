import type { LiveOrderStatus } from './types'

// One source of truth for how an order status is coloured, anywhere in the app:
// the board columns, the history badge, and any dot or chip.
//
// THE RULE, and the reason for it:
//
// 1. The error red is fixed. Rejected (2) and Cancelled by restaurant (7) always
//    wear the standard --c-error-* red, never the tenant's colour. Red means
//    something went wrong, so it must never be themeable.
//
// 2. Every other status takes its colour from the restaurant's own palette when
//    that is safe, so the product looks like the tenant's product. It is safe
//    only when the brand hue is far enough from the error hue AND the swatch is
//    saturated and mid-toned enough to carry dark text: a brand that is red,
//    near-red (deep orange, maroon, brown), washed out, too dark or too light
//    falls back to the fixed set below. Otherwise a brand-new order on a red
//    tenant reads like a failure - which is exactly what happened twice.
//
// 3. When the brand is used, the four live states take four steps that are far
//    apart in weight (solid, tinted, ringed, and the fixed positive mint), not
//    four neighbouring shades. A restaurant office screen is not calibrated, and
//    four shades of one hue blur together there.
//
// 4. Nothing here is per-tenant. The decision is read once from --c-brand-600.
//    Do not replace it with a per-tenant exception, and do not delete it as an
//    optimisation: it is the thing that keeps red meaning error.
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

// A terminal state gets its own fixed treatment, never a tint of the tenant hue.
// Mint sat next to a green brand's pale tint and the two were indistinguishable,
// and "the customer has it" is a fact, not a mood: it does not follow the theme.
const TERMINAL: StatusStyle = {
  // stone-800 is in the compiled scale; stone-700 is not, and a class the
  // stylesheet never emits renders as white text on white.
  dot: 'bg-stone-800',
  surface: 'bg-white/90',
  badge: 'bg-stone-800 text-white',
}

const NEUTRAL: StatusStyle = {
  dot: 'bg-stone-400',
  surface: 'bg-cream-50/70',
  badge: 'bg-cream-100 text-ink-500',
}

/** Fixed colours: used for the error states always, and for everything else
 *  when the tenant palette is not safe to carry a status meaning. */
export const FALLBACK_STYLE: Record<LiveOrderStatus, StatusStyle> = {
  // A new order needs attention, but it is not a warning and not a fault.
  new: { dot: 'bg-sky-500', surface: 'bg-white/90', badge: 'bg-sky-50 text-sky-800' },
  preparing: { dot: 'bg-gold-500', surface: 'bg-white/90', badge: 'bg-gold-50 text-gold-800' },
  ready: POSITIVE,
  // Handed to the driver is a normal step, not a warning and not a fault.
  outForDelivery: { dot: 'bg-stone-500', surface: 'bg-white/90', badge: 'bg-stone-100 text-ink-700' },
  deliveredToCustomer: TERMINAL,
  rejected: NEGATIVE,
  cancelled: NEGATIVE,
  unknown: NEGATIVE,
}

/** Tenant-palette colours for the non-error states, used only when the brand
 *  swatch passes the safety test below. Four steps, chosen for separation:
 *  solid brand, brand tint, brand tint with a ring, and the fixed positive mint. */
export const BRAND_STYLE: Record<LiveOrderStatus, StatusStyle> = {
  ...FALLBACK_STYLE,
  new: { dot: 'bg-brand-600', surface: 'bg-white/90', badge: 'bg-brand-600 text-white' },
  preparing: { dot: 'bg-brand-400', surface: 'bg-white/90', badge: 'bg-brand-100 text-brand-700' },
  // Delivered to the driver keeps the neutral stone treatment even on a
  // brand-safe tenant. A third tint of the same hue sat too close to Preparing
  // on a green brand, and "on its way" is not a brand moment: it is a fact about
  // the order. Stone separates it from both the brand tints and the mint.
}

const ERROR_HUE = 0
const MIN_HUE_DISTANCE = 40
const MIN_SATURATION = 0.25
const MIN_LIGHTNESS = 0.18
const MAX_LIGHTNESS = 0.78

/** Parses `--c-brand-600` as written in index.css: "220 38 38". */
export function parseBrandSwatch(value: string | null | undefined): { h: number; s: number; l: number } | null {
  if (!value) return null
  const parts = value.trim().replace(/^rgba?\(|\)$/g, '').split(/[\s,/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const [r, g, b] = parts.slice(0, 3).map((part) => Number.parseFloat(part))
  if (![r, g, b].every((channel) => Number.isFinite(channel))) return null
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  const delta = max - min
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (delta !== 0) {
    if (max === red) h = ((green - blue) / delta) % 6
    else if (max === green) h = (blue - red) / delta + 2
    else h = (red - green) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s, l }
}

/** Is the tenant's brand swatch safe to carry a status meaning? */
export function brandSwatchIsSafe(value: string | null | undefined): boolean {
  const swatch = parseBrandSwatch(value)
  if (!swatch) return false
  const distance = Math.min(Math.abs(swatch.h - ERROR_HUE), 360 - Math.abs(swatch.h - ERROR_HUE))
  if (distance < MIN_HUE_DISTANCE) return false
  if (swatch.s < MIN_SATURATION) return false
  if (swatch.l < MIN_LIGHTNESS || swatch.l > MAX_LIGHTNESS) return false
  return true
}

export function statusStyleFor(status: LiveOrderStatus, brandSafe: boolean): StatusStyle {
  const set = brandSafe ? BRAND_STYLE : FALLBACK_STYLE
  return set[status] ?? FALLBACK_STYLE.unknown
}

/** The fixed set, kept under its old name for callers that do not have a brand
 *  read (tests, and anything rendered outside a themed document). */
export const STATUS_STYLE = FALLBACK_STYLE

export function statusBadgeClass(status: LiveOrderStatus | undefined | null, brandSafe = false): string {
  if (!status) return NEUTRAL.badge
  return statusStyleFor(status, brandSafe).badge
}

export function statusDotClass(status: LiveOrderStatus | undefined | null, brandSafe = false): string {
  if (!status) return NEUTRAL.dot
  return statusStyleFor(status, brandSafe).dot
}

export function statusSurfaceClass(status: LiveOrderStatus | undefined | null, brandSafe = false): string {
  if (!status) return NEUTRAL.surface
  return statusStyleFor(status, brandSafe).surface
}
