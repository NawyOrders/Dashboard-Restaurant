import { ApiError, isRecord, numberOrNull, stringOrNull } from './types'
import { isUuid } from './shared'

// Daily recurring time-window offers (Happy Hour / Flash Deal).
// The backend has create, item swap and enable/pause only: no admin list, get or delete.
export type DailyDiscountType = 'Percentage' | 'FixedOverridePrice'
export type DailyOfferStatus = 'Disabled' | 'Scheduled' | 'ActiveNow' | 'OutsideDailyWindow' | 'Expired'

export const DAILY_DISCOUNT_TYPES: readonly DailyDiscountType[] = ['Percentage', 'FixedOverridePrice']
export const DAILY_OFFER_STATUSES: readonly DailyOfferStatus[] = ['Disabled', 'Scheduled', 'ActiveNow', 'OutsideDailyWindow', 'Expired']

export type DailyOfferItemInput = {
  menuItemId: string
  itemSizeId?: string | null
  overridePrice?: number | null
}

export type CreateDailyOfferInput = {
  titleAr: string
  titleEn: string
  descriptionAr?: string | null
  descriptionEn?: string | null
  dailyStartTime: string
  dailyEndTime: string
  startsAtUtc: string
  endsAtUtc: string
  discountType: DailyDiscountType
  discountValue?: number | null
  items: DailyOfferItemInput[]
  isEnabled: boolean
  notifyCustomers: boolean
}

export type DailyOfferItem = {
  id: string
  menuItemId: string
  menuItemNameAr: string
  menuItemNameEn: string
  itemSizeId: string | null
  itemSizeNameAr: string | null
  itemSizeNameEn: string | null
  originalPrice: number | null
  overridePrice: number | null
  effectivePrice: number | null
}

export type DailyOffer = {
  id: string
  titleAr: string
  titleEn: string
  descriptionAr: string | null
  descriptionEn: string | null
  dailyStartTime: string
  dailyEndTime: string
  isOvernightWindow: boolean
  startsAtUtc: string
  endsAtUtc: string
  discountType: DailyDiscountType
  discountValue: number | null
  isEnabled: boolean
  isCurrentlyActive: boolean
  status: DailyOfferStatus
  timeZoneId: string | null
  items: DailyOfferItem[]
}

function reqString(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new ApiError('invalidResponse')
  return value
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T
  throw new ApiError('invalidResponse')
}

export function parseDailyOfferItem(value: unknown): DailyOfferItem {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  return {
    id: reqString(value.id),
    menuItemId: reqString(value.menuItemId),
    menuItemNameAr: stringOrNull(value.menuItemNameAr) ?? '',
    menuItemNameEn: stringOrNull(value.menuItemNameEn) ?? '',
    itemSizeId: stringOrNull(value.itemSizeId),
    itemSizeNameAr: stringOrNull(value.itemSizeNameAr),
    itemSizeNameEn: stringOrNull(value.itemSizeNameEn),
    originalPrice: numberOrNull(value.originalPrice),
    overridePrice: numberOrNull(value.overridePrice),
    effectivePrice: numberOrNull(value.effectivePrice),
  }
}

export function parseDailyOffer(value: unknown): DailyOffer {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  if (value.items != null && !Array.isArray(value.items)) throw new ApiError('invalidResponse')
  return {
    id: reqString(value.id),
    titleAr: stringOrNull(value.titleAr) ?? '',
    titleEn: stringOrNull(value.titleEn) ?? '',
    descriptionAr: stringOrNull(value.descriptionAr),
    descriptionEn: stringOrNull(value.descriptionEn),
    dailyStartTime: reqString(value.dailyStartTime),
    dailyEndTime: reqString(value.dailyEndTime),
    isOvernightWindow: value.isOvernightWindow === true,
    startsAtUtc: reqString(value.startsAtUtc),
    endsAtUtc: reqString(value.endsAtUtc),
    discountType: oneOf(DAILY_DISCOUNT_TYPES, value.discountType),
    discountValue: numberOrNull(value.discountValue),
    isEnabled: value.isEnabled === true,
    isCurrentlyActive: value.isCurrentlyActive === true,
    status: oneOf(DAILY_OFFER_STATUSES, value.status),
    timeZoneId: stringOrNull(value.timeZoneId),
    items: ((value.items ?? []) as unknown[]).map(parseDailyOfferItem),
  }
}

// The admin list answers with a paged envelope; the page only needs the rows
export function parseDailyOfferPage(value: unknown): DailyOffer[] {
  if (!isRecord(value) || !Array.isArray(value.items)) throw new ApiError('invalidResponse')
  return value.items.map(parseDailyOffer)
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/

export function validateDailyOfferItems(items: DailyOfferItemInput[], discountType: DailyDiscountType): void {
  if (items.length === 0 || items.length > 50) throw new ApiError('validation')
  const seen = new Set<string>()
  for (const item of items) {
    if (!isUuid(item.menuItemId)) throw new ApiError('validation')
    if (item.itemSizeId != null && !isUuid(item.itemSizeId)) throw new ApiError('validation')
    const key = `${item.menuItemId}:${item.itemSizeId ?? ''}`
    if (seen.has(key)) throw new ApiError('validation')
    seen.add(key)
    if (item.overridePrice != null && !(item.overridePrice > 0)) throw new ApiError('validation')
    if (discountType === 'FixedOverridePrice' && item.overridePrice == null) throw new ApiError('validation')
  }
}

export function validateCreateDailyOffer(input: CreateDailyOfferInput): void {
  if (!input.titleAr.trim() || !input.titleEn.trim()) throw new ApiError('validation')
  if (!TIME.test(input.dailyStartTime) || !TIME.test(input.dailyEndTime)) throw new ApiError('validation')
  if (input.dailyStartTime === input.dailyEndTime) throw new ApiError('validation')
  const starts = Date.parse(input.startsAtUtc)
  const ends = Date.parse(input.endsAtUtc)
  if (Number.isNaN(starts) || Number.isNaN(ends) || ends <= starts) throw new ApiError('validation')
  if (!DAILY_DISCOUNT_TYPES.includes(input.discountType)) throw new ApiError('validation')
  if (input.discountType === 'Percentage') {
    if (input.discountValue == null || !(input.discountValue > 0 && input.discountValue < 100)) throw new ApiError('validation')
  }
  validateDailyOfferItems(input.items, input.discountType)
}

// The API takes full time-of-day strings
export function toApiTime(value: string): string {
  return /^\d{2}:\d{2}$/.test(value) ? `${value}:00` : value
}
