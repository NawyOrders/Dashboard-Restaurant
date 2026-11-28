import { ApiError, isRecord, numberOrNull, stringOrNull } from './types'

// Discount coupons: GET/POST /api/v1/admin/coupons, PATCH/DELETE /{couponId}.
// The endpoints need offers.manage. The storefront checks a code with
// POST /api/v1/coupons/validate, so what staff save here is what customers get.
export type CouponDiscountType = 'Percentage' | 'FixedAmount' | 'FreeDelivery'
export type CouponStatus = 'Scheduled' | 'Active' | 'Expired' | 'Exhausted' | 'Disabled'

export const COUPON_DISCOUNT_TYPES: readonly CouponDiscountType[] = ['Percentage', 'FixedAmount', 'FreeDelivery']
export const COUPON_STATUSES: readonly CouponStatus[] = ['Scheduled', 'Active', 'Expired', 'Exhausted', 'Disabled']

export type Coupon = {
  id: string
  code: string
  titleAr: string
  titleEn: string
  discountType: CouponDiscountType
  discountValue: number
  maxDiscountAmount: number | null
  minOrderSubTotal: number | null
  startsAtUtc: string
  endsAtUtc: string
  maxTotalUses: number | null
  maxUsesPerCustomer: number | null
  currentUses: number
  totalDiscountGrantedEgp: number
  firstOrderOnly: boolean
  isActive: boolean
  status: CouponStatus
  createdAtUtc: string | null
  modifiedAtUtc: string | null
}

export type ListCouponsQuery = { status?: CouponStatus; pageNumber?: number; pageSize?: number }

export type CreateCouponInput = {
  code: string
  titleAr: string
  titleEn: string
  discountType: CouponDiscountType
  discountValue: number
  maxDiscountAmount?: number | null
  minOrderSubTotal?: number | null
  startsAtUtc: string
  endsAtUtc: string
  maxTotalUses?: number | null
  maxUsesPerCustomer?: number | null
  firstOrderOnly: boolean
  isActive: boolean
  notifyCustomers: boolean
}

// PATCH only changes what is sent. A limit is removed with its clear flag,
// because a missing field means "leave as is".
export type UpdateCouponInput = {
  code?: string
  titleAr?: string
  titleEn?: string
  discountType?: CouponDiscountType
  discountValue?: number
  maxDiscountAmount?: number | null
  clearMaxDiscountAmount?: boolean
  minOrderSubTotal?: number | null
  clearMinOrderSubTotal?: boolean
  startsAtUtc?: string
  endsAtUtc?: string
  maxTotalUses?: number | null
  clearMaxTotalUses?: boolean
  maxUsesPerCustomer?: number | null
  clearMaxUsesPerCustomer?: boolean
  firstOrderOnly?: boolean
  isActive?: boolean
}

function oneOf<T extends string>(list: readonly T[], value: unknown): T {
  if (typeof value !== 'string' || !(list as readonly string[]).includes(value)) throw new ApiError('invalidResponse')
  return value as T
}

function reqString(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('invalidResponse')
  return value
}

function reqNumber(value: unknown): number {
  const n = numberOrNull(value)
  if (n === null) throw new ApiError('invalidResponse')
  return n
}

export function parseCoupon(value: unknown): Coupon {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  return {
    id: reqString(value.id),
    code: reqString(value.code),
    titleAr: stringOrNull(value.titleAr) ?? '',
    titleEn: stringOrNull(value.titleEn) ?? '',
    discountType: oneOf(COUPON_DISCOUNT_TYPES, value.discountType),
    discountValue: numberOrNull(value.discountValue) ?? 0,
    maxDiscountAmount: numberOrNull(value.maxDiscountAmount),
    minOrderSubTotal: numberOrNull(value.minOrderSubTotal),
    startsAtUtc: reqString(value.startsAtUtc),
    endsAtUtc: reqString(value.endsAtUtc),
    maxTotalUses: numberOrNull(value.maxTotalUses),
    maxUsesPerCustomer: numberOrNull(value.maxUsesPerCustomer),
    currentUses: reqNumber(value.currentUses ?? 0),
    totalDiscountGrantedEgp: numberOrNull(value.totalDiscountGrantedEgp) ?? 0,
    firstOrderOnly: value.firstOrderOnly === true,
    isActive: value.isActive === true,
    status: oneOf(COUPON_STATUSES, value.status),
    createdAtUtc: stringOrNull(value.createdAtUtc),
    modifiedAtUtc: stringOrNull(value.modifiedAtUtc),
  }
}

const CODE = /^[A-Za-z0-9_-]{3,32}$/

export function isValidCouponCode(code: string): boolean {
  return CODE.test(code)
}

function validateTiming(startsAtUtc: string, endsAtUtc: string): void {
  const start = Date.parse(startsAtUtc)
  const end = Date.parse(endsAtUtc)
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) throw new ApiError('validation')
}

function validateRule(type: CouponDiscountType, value: number, max: number | null | undefined): void {
  if (type === 'FreeDelivery') return
  if (!Number.isFinite(value) || value <= 0) throw new ApiError('validation')
  if (type === 'Percentage' && value > 100) throw new ApiError('validation')
  if (max != null && (!Number.isFinite(max) || max <= 0)) throw new ApiError('validation')
}

function validateLimit(value: number | null | undefined): void {
  if (value != null && (!Number.isInteger(value) || value < 1)) throw new ApiError('validation')
}

export function validateCreateCoupon(input: CreateCouponInput): void {
  if (!isValidCouponCode(input.code)) throw new ApiError('validation')
  for (const title of [input.titleAr, input.titleEn]) {
    if (!title.trim() || title.length > 200) throw new ApiError('validation')
  }
  if (!COUPON_DISCOUNT_TYPES.includes(input.discountType)) throw new ApiError('validation')
  validateRule(input.discountType, input.discountValue, input.maxDiscountAmount)
  if (input.minOrderSubTotal != null && (!Number.isFinite(input.minOrderSubTotal) || input.minOrderSubTotal < 0)) {
    throw new ApiError('validation')
  }
  validateLimit(input.maxTotalUses)
  validateLimit(input.maxUsesPerCustomer)
  validateTiming(input.startsAtUtc, input.endsAtUtc)
}

export function validateUpdateCoupon(input: UpdateCouponInput): void {
  if (input.code !== undefined && !isValidCouponCode(input.code)) throw new ApiError('validation')
  for (const title of [input.titleAr, input.titleEn]) {
    if (title !== undefined && (!title.trim() || title.length > 200)) throw new ApiError('validation')
  }
  if (input.discountType !== undefined && !COUPON_DISCOUNT_TYPES.includes(input.discountType)) {
    throw new ApiError('validation')
  }
  if (input.discountValue !== undefined && input.discountType !== 'FreeDelivery') {
    if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) throw new ApiError('validation')
    if (input.discountType === 'Percentage' && input.discountValue > 100) throw new ApiError('validation')
  }
  if (input.maxDiscountAmount != null && (!Number.isFinite(input.maxDiscountAmount) || input.maxDiscountAmount <= 0)) {
    throw new ApiError('validation')
  }
  validateLimit(input.maxTotalUses)
  validateLimit(input.maxUsesPerCustomer)
  if (input.startsAtUtc !== undefined && input.endsAtUtc !== undefined) {
    validateTiming(input.startsAtUtc, input.endsAtUtc)
  }
}

export function validateCouponListQuery(query: ListCouponsQuery): void {
  if (query.status !== undefined && !COUPON_STATUSES.includes(query.status)) throw new ApiError('validation')
}
