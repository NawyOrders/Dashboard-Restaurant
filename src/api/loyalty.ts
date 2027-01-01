import { isOwner, OWNER_ROLES } from '../authz'
import { ApiError, isRecord, numberOrNull, stringOrNull } from './types'

// Owner-only loyalty program: /api/v1/admin/loyalty (config, status, rewards)
export type LoyaltyRewardType = 'FreeMenuItem' | 'FixedDiscountVoucher' | 'PercentageDiscountVoucher' | 'FreeDeliveryVoucher'

export const LOYALTY_REWARD_TYPES: readonly LoyaltyRewardType[] = [
  'FreeMenuItem',
  'FixedDiscountVoucher',
  'PercentageDiscountVoucher',
  'FreeDeliveryVoucher',
]

export const LOYALTY_OWNER_ROLES: readonly string[] = OWNER_ROLES

export function isLoyaltyOwner(roles: readonly string[] | null | undefined): boolean {
  return isOwner(roles)
}

export type LoyaltyPriceRange = { minNetAmount: number; maxNetAmount: number | null; pointsAwarded: number }

export type LoyaltyEarningRules = {
  enableSpendRatio: boolean
  pointsPerCurrencyBlock: number
  currencyBlockAmount: number
  enableOrderCount: boolean
  pointsPerOrder: number
  everyNthOrderMilestone: number | null
  everyNthOrderBonusPoints: number
  enablePriceRanges: boolean
  priceRanges: LoyaltyPriceRange[]
  signupWelcomeBonusPoints: number
  referralFirstOrderBonusPoints: number
}

export type LoyaltyTier = { code: string; nameAr: string; nameEn: string; minLifetimePoints: number; multiplier: number }

export type LoyaltyStreakMilestone = {
  requiredStreak: number
  badgeNameAr: string
  badgeNameEn?: string | null
  pointMultiplier: number
  bonusPoints: number
  grantFreezeShield: boolean
}

export type LoyaltyStreaks = { isEnabled: boolean; windowDays: number; graceHours: number; milestones: LoyaltyStreakMilestone[] }

export type LoyaltyConfig = {
  isEnabled: boolean
  programNameAr: string
  programNameEn: string
  currencyValuePerPoint: number
  minPointsToRedeem: number
  maxOrderDiscountPercentageFromPoints: number
  allowStackingWithCoupons: boolean
  inactivityExpiryDays: number | null
  earningRules: LoyaltyEarningRules
  tiers: LoyaltyTier[]
  streaks: LoyaltyStreaks
  version: number
  updatedAtUtc: string | null
}

export type SaveLoyaltyConfigInput = Omit<LoyaltyConfig, 'version' | 'updatedAtUtc'>

export type LoyaltyReward = {
  id: string
  titleAr: string
  titleEn: string
  descriptionAr: string | null
  descriptionEn: string | null
  imageKey: string | null
  imageUrl: string | null
  rewardType: LoyaltyRewardType
  pointsCost: number
  menuItemId: string | null
  itemSizeId: string | null
  discountValue: number | null
  maxDiscountAmount: number | null
  minOrderSubTotal: number | null
  redemptionValidityDays: number | null
  maxRedemptionsPerCustomer: number | null
  sortOrder: number
  isActive: boolean
  createdAtUtc: string | null
  modifiedAtUtc: string | null
}

export type SaveLoyaltyRewardInput = {
  titleAr: string
  titleEn: string
  descriptionAr?: string | null
  descriptionEn?: string | null
  imageKey?: string | null
  rewardType: LoyaltyRewardType
  pointsCost: number
  menuItemId?: string | null
  itemSizeId?: string | null
  discountValue?: number | null
  maxDiscountAmount?: number | null
  minOrderSubTotal?: number | null
  redemptionValidityDays?: number | null
  maxRedemptionsPerCustomer?: number | null
  sortOrder?: number
  isActive?: boolean
}

export type LoyaltyImageUploadRequest = { fileName: string; contentType: string; sizeBytes: number }
export type LoyaltyImageUploadUrl = {
  objectKey: string
  uploadUrl: string
  expiresAtUtc: string
  contentType: string
  maximumSizeBytes: number
}

export const LOYALTY_IMAGE_TYPES = ['image/webp', 'image/png', 'image/jpeg'] as const
export const LOYALTY_IMAGE_MAX_BYTES = 5 * 1024 * 1024

export function validateLoyaltyImageRequest(input: LoyaltyImageUploadRequest): void {
  if (
    !input.fileName.trim() ||
    !(LOYALTY_IMAGE_TYPES as readonly string[]).includes(input.contentType) ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes < 1 ||
    input.sizeBytes > LOYALTY_IMAGE_MAX_BYTES
  ) {
    throw new ApiError('validation')
  }
}

export function emptyLoyaltyConfig(): LoyaltyConfig {
  return {
    isEnabled: false,
    programNameAr: 'برنامج الولاء',
    programNameEn: 'Loyalty Program',
    currencyValuePerPoint: 0,
    minPointsToRedeem: 100,
    maxOrderDiscountPercentageFromPoints: 50,
    allowStackingWithCoupons: false,
    inactivityExpiryDays: null,
    earningRules: {
      enableSpendRatio: false,
      pointsPerCurrencyBlock: 0,
      currencyBlockAmount: 0,
      enableOrderCount: false,
      pointsPerOrder: 0,
      everyNthOrderMilestone: null,
      everyNthOrderBonusPoints: 0,
      enablePriceRanges: false,
      priceRanges: [],
      signupWelcomeBonusPoints: 0,
      referralFirstOrderBonusPoints: 0,
    },
    tiers: [],
    streaks: { isEnabled: false, windowDays: 7, graceHours: 0, milestones: [] },
    version: 0,
    updatedAtUtc: null,
  }
}

function reqString(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('invalidResponse')
  return value
}

function num(value: unknown, fallback = 0): number {
  return numberOrNull(value) ?? fallback
}

function list(value: unknown): unknown[] {
  if (value == null) return []
  if (!Array.isArray(value)) throw new ApiError('invalidResponse')
  return value
}

export function parseLoyaltyConfig(value: unknown): LoyaltyConfig {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  const base = emptyLoyaltyConfig()
  const rules = isRecord(value.earningRules) ? value.earningRules : {}
  const streaks = isRecord(value.streaks) ? value.streaks : {}
  return {
    isEnabled: value.isEnabled === true,
    programNameAr: stringOrNull(value.programNameAr) ?? base.programNameAr,
    programNameEn: stringOrNull(value.programNameEn) ?? base.programNameEn,
    currencyValuePerPoint: num(value.currencyValuePerPoint),
    minPointsToRedeem: num(value.minPointsToRedeem, base.minPointsToRedeem),
    maxOrderDiscountPercentageFromPoints: num(value.maxOrderDiscountPercentageFromPoints, 50),
    allowStackingWithCoupons: value.allowStackingWithCoupons === true,
    inactivityExpiryDays: numberOrNull(value.inactivityExpiryDays),
    earningRules: {
      enableSpendRatio: rules.enableSpendRatio === true,
      pointsPerCurrencyBlock: num(rules.pointsPerCurrencyBlock),
      currencyBlockAmount: num(rules.currencyBlockAmount),
      enableOrderCount: rules.enableOrderCount === true,
      pointsPerOrder: num(rules.pointsPerOrder),
      everyNthOrderMilestone: numberOrNull(rules.everyNthOrderMilestone),
      everyNthOrderBonusPoints: num(rules.everyNthOrderBonusPoints),
      enablePriceRanges: rules.enablePriceRanges === true,
      priceRanges: list(rules.priceRanges).map((row) => {
        if (!isRecord(row)) throw new ApiError('invalidResponse')
        return { minNetAmount: num(row.minNetAmount), maxNetAmount: numberOrNull(row.maxNetAmount), pointsAwarded: num(row.pointsAwarded) }
      }),
      signupWelcomeBonusPoints: num(rules.signupWelcomeBonusPoints),
      referralFirstOrderBonusPoints: num(rules.referralFirstOrderBonusPoints),
    },
    tiers: list(value.tiers).map((row) => {
      if (!isRecord(row)) throw new ApiError('invalidResponse')
      return {
        code: reqString(row.code),
        nameAr: stringOrNull(row.nameAr) ?? '',
        nameEn: stringOrNull(row.nameEn) ?? '',
        minLifetimePoints: num(row.minLifetimePoints),
        multiplier: num(row.multiplier, 1),
      }
    }),
    streaks: {
      isEnabled: streaks.isEnabled === true,
      windowDays: num(streaks.windowDays, 7),
      graceHours: num(streaks.graceHours),
      milestones: list(streaks.milestones).map((row) => {
        if (!isRecord(row)) throw new ApiError('invalidResponse')
        return {
          requiredStreak: num(row.requiredStreak),
          badgeNameAr: stringOrNull(row.badgeNameAr) ?? '',
          badgeNameEn: stringOrNull(row.badgeNameEn),
          pointMultiplier: num(row.pointMultiplier, 1),
          bonusPoints: num(row.bonusPoints),
          grantFreezeShield: row.grantFreezeShield === true,
        }
      }),
    },
    version: num(value.version),
    updatedAtUtc: stringOrNull(value.updatedAtUtc),
  }
}

export function parseLoyaltyReward(value: unknown): LoyaltyReward {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  const type = value.rewardType
  if (typeof type !== 'string' || !(LOYALTY_REWARD_TYPES as readonly string[]).includes(type)) throw new ApiError('invalidResponse')
  return {
    id: reqString(value.id),
    titleAr: stringOrNull(value.titleAr) ?? '',
    titleEn: stringOrNull(value.titleEn) ?? '',
    descriptionAr: stringOrNull(value.descriptionAr),
    descriptionEn: stringOrNull(value.descriptionEn),
    imageKey: stringOrNull(value.imageKey),
    imageUrl: safeHttpsUrl(stringOrNull(value.imageUrl)),
    rewardType: type as LoyaltyRewardType,
    pointsCost: num(value.pointsCost),
    menuItemId: stringOrNull(value.menuItemId),
    itemSizeId: stringOrNull(value.itemSizeId),
    discountValue: numberOrNull(value.discountValue),
    maxDiscountAmount: numberOrNull(value.maxDiscountAmount),
    minOrderSubTotal: numberOrNull(value.minOrderSubTotal),
    redemptionValidityDays: numberOrNull(value.redemptionValidityDays),
    maxRedemptionsPerCustomer: numberOrNull(value.maxRedemptionsPerCustomer),
    sortOrder: num(value.sortOrder),
    isActive: value.isActive === true,
    createdAtUtc: stringOrNull(value.createdAtUtc),
    modifiedAtUtc: stringOrNull(value.modifiedAtUtc),
  }
}

// Only https addresses are used for images and uploads
export function safeHttpsUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null
  } catch {
    return null
  }
}

export function parseLoyaltyImageUploadUrl(value: unknown): LoyaltyImageUploadUrl {
  if (!isRecord(value)) throw new ApiError('invalidResponse')
  const uploadUrl = safeHttpsUrl(reqString(value.uploadUrl))
  if (!uploadUrl) throw new ApiError('invalidResponse')
  return {
    objectKey: reqString(value.objectKey),
    uploadUrl,
    expiresAtUtc: stringOrNull(value.expiresAtUtc) ?? '',
    contentType: reqString(value.contentType),
    maximumSizeBytes: num(value.maximumSizeBytes, LOYALTY_IMAGE_MAX_BYTES),
  }
}

// Clears the fields the chosen reward type must not carry
export function normalizeRewardPayload(input: SaveLoyaltyRewardInput): SaveLoyaltyRewardInput {
  const base = { ...input }
  switch (input.rewardType) {
    case 'FreeMenuItem':
      return { ...base, itemSizeId: input.itemSizeId ?? null, discountValue: null, maxDiscountAmount: null }
    case 'FixedDiscountVoucher':
      return { ...base, menuItemId: null, itemSizeId: null, maxDiscountAmount: null }
    case 'PercentageDiscountVoucher':
      return { ...base, menuItemId: null, itemSizeId: null, maxDiscountAmount: input.maxDiscountAmount ?? null }
    case 'FreeDeliveryVoucher':
      return { ...base, menuItemId: null, itemSizeId: null, discountValue: null, maxDiscountAmount: null }
  }
}

export function validateLoyaltyReward(input: SaveLoyaltyRewardInput): void {
  const title = (value: string) => value.trim().length >= 1 && value.trim().length <= 200
  const optLen = (value?: string | null) => value == null || value.length <= 500
  const optMin = (value: number | null | undefined, min: number) => value == null || (Number.isFinite(value) && value >= min)
  const optInt = (value: number | null | undefined, min: number, max: number) =>
    value == null || (Number.isInteger(value) && value >= min && value <= max)
  const ok =
    title(input.titleAr) &&
    title(input.titleEn) &&
    optLen(input.descriptionAr) &&
    optLen(input.descriptionEn) &&
    (LOYALTY_REWARD_TYPES as readonly string[]).includes(input.rewardType) &&
    Number.isInteger(input.pointsCost) &&
    input.pointsCost >= 1 &&
    optMin(input.minOrderSubTotal, 0) &&
    optInt(input.redemptionValidityDays, 1, 3650) &&
    (input.maxRedemptionsPerCustomer == null || (Number.isInteger(input.maxRedemptionsPerCustomer) && input.maxRedemptionsPerCustomer >= 1)) &&
    (input.sortOrder == null || (Number.isInteger(input.sortOrder) && input.sortOrder >= 0))
  if (!ok) throw new ApiError('validation')
  const n = normalizeRewardPayload(input)
  const sameNull = (a: unknown, b: unknown) => (a ?? null) === (b ?? null)
  if (!sameNull(n.menuItemId, input.menuItemId) || !sameNull(n.itemSizeId, input.itemSizeId) && input.rewardType !== 'FreeMenuItem') {
    throw new ApiError('validation')
  }
  if (!sameNull(n.discountValue, input.discountValue) || !sameNull(n.maxDiscountAmount, input.maxDiscountAmount)) {
    throw new ApiError('validation')
  }
  if (input.rewardType === 'FreeMenuItem' && !input.menuItemId) throw new ApiError('validation')
  if (input.rewardType === 'FixedDiscountVoucher' && !(input.discountValue != null && input.discountValue > 0)) throw new ApiError('validation')
  if (input.rewardType === 'PercentageDiscountVoucher') {
    if (!(input.discountValue != null && input.discountValue > 0 && input.discountValue <= 100)) throw new ApiError('validation')
    if (input.maxDiscountAmount != null && input.maxDiscountAmount <= 0) throw new ApiError('validation')
  }
}

// Returns the list of problems with a program config, as keys the page can // translate
export type LoyaltyIssue =
  | 'names'
  | 'pointValue'
  | 'minPoints'
  | 'maxDiscount'
  | 'expiry'
  | 'spendRatio'
  | 'orderCount'
  | 'bonus'
  | 'priceRanges'
  | 'baseTier'
  | 'tierCodes'
  | 'streakWindow'
  | 'streakMilestones'
  | 'noRule'

export function validateLoyaltyConfig(cfg: SaveLoyaltyConfigInput): LoyaltyIssue[] {
  const issues: LoyaltyIssue[] = []
  const r = cfg.earningRules
  if (!cfg.programNameAr.trim() || !cfg.programNameEn.trim() || cfg.programNameAr.length > 200 || cfg.programNameEn.length > 200) issues.push('names')
  if (!(cfg.currencyValuePerPoint > 0 && cfg.currencyValuePerPoint <= 1000)) issues.push('pointValue')
  if (!Number.isInteger(cfg.minPointsToRedeem) || cfg.minPointsToRedeem < 1) issues.push('minPoints')
  if (!(cfg.maxOrderDiscountPercentageFromPoints > 0 && cfg.maxOrderDiscountPercentageFromPoints <= 100)) issues.push('maxDiscount')
  if (cfg.inactivityExpiryDays !== null && !(Number.isInteger(cfg.inactivityExpiryDays) && cfg.inactivityExpiryDays >= 1 && cfg.inactivityExpiryDays <= 3650)) {
    issues.push('expiry')
  }
  if (r.enableSpendRatio && !(r.pointsPerCurrencyBlock >= 1 && r.currencyBlockAmount > 0)) issues.push('spendRatio')
  if (r.enableOrderCount) {
    const milestone = r.everyNthOrderMilestone
    const bad =
      r.pointsPerOrder < 0 ||
      r.everyNthOrderBonusPoints < 0 ||
      (milestone === null && r.everyNthOrderBonusPoints !== 0) ||
      (milestone !== null && (milestone < 2 || r.everyNthOrderBonusPoints < 1)) ||
      !(r.pointsPerOrder >= 1 || (milestone !== null && milestone >= 2 && r.everyNthOrderBonusPoints >= 1))
    if (bad) issues.push('orderCount')
  }
  if (r.signupWelcomeBonusPoints < 0 || r.referralFirstOrderBonusPoints < 0) issues.push('bonus')
  if (r.enablePriceRanges || r.priceRanges.length > 0) {
    const sorted = [...r.priceRanges].sort((a, b) => a.minNetAmount - b.minNetAmount)
    let bad = r.enablePriceRanges && sorted.length === 0
    sorted.forEach((row, index) => {
      if (!Number.isFinite(row.minNetAmount) || !Number.isFinite(row.pointsAwarded)) bad = true
      if (row.minNetAmount < 0 || row.pointsAwarded < 1) bad = true
      if (row.maxNetAmount !== null && !Number.isFinite(row.maxNetAmount)) bad = true
      if (row.maxNetAmount !== null && row.maxNetAmount < row.minNetAmount) bad = true
      if (index > 0) {
        const prev = sorted[index - 1]
        if (prev.maxNetAmount === null || row.minNetAmount <= prev.maxNetAmount) bad = true
      }
    })
    if (bad) issues.push('priceRanges')
  }
  if (cfg.tiers.length > 0) {
    if (!cfg.tiers.some((tier) => tier.minLifetimePoints === 0)) issues.push('baseTier')
    const codes = new Set<string>()
    const thresholds = new Set<number>()
    let badTiers = false
    for (const tier of cfg.tiers) {
      const code = tier.code.trim()
      if (!code || code.length > 40) badTiers = true
      if (codes.has(code.toLowerCase())) badTiers = true
      codes.add(code.toLowerCase())
      if (!tier.nameAr.trim() || tier.nameAr.length > 100) badTiers = true
      if (tier.nameEn.length > 100) badTiers = true
      if (!Number.isInteger(tier.minLifetimePoints) || tier.minLifetimePoints < 0) badTiers = true
      if (thresholds.has(tier.minLifetimePoints)) badTiers = true
      thresholds.add(tier.minLifetimePoints)
      if (!(Number.isFinite(tier.multiplier) && tier.multiplier >= 1 && tier.multiplier <= 10)) badTiers = true
    }
    if (badTiers) issues.push('tierCodes')
  }
  const streaks = cfg.streaks
  if (streaks.isEnabled) {
    const windowOk = Number.isInteger(streaks.windowDays) && streaks.windowDays >= 1 && streaks.windowDays <= 90
    const graceOk = Number.isInteger(streaks.graceHours) && streaks.graceHours >= 0 && streaks.graceHours <= 168
    if (!windowOk || !graceOk) issues.push('streakWindow')
  }
  // The API refuses streaks that are on with nothing to reach
  if (streaks.isEnabled && streaks.milestones.length === 0) issues.push('streakMilestones')
  if (streaks.milestones.length > 0) {
    const seen = new Set<number>()
    let badMilestones = false
    for (const milestone of streaks.milestones) {
      // The API refuses a milestone below the second order
      if (!Number.isInteger(milestone.requiredStreak) || milestone.requiredStreak < 2) badMilestones = true
      if (seen.has(milestone.requiredStreak)) badMilestones = true
      seen.add(milestone.requiredStreak)
      if (!milestone.badgeNameAr.trim() || milestone.badgeNameAr.length > 60) badMilestones = true
      if (milestone.badgeNameEn != null && milestone.badgeNameEn.length > 60) badMilestones = true
      if (!(Number.isFinite(milestone.pointMultiplier) && milestone.pointMultiplier >= 1 && milestone.pointMultiplier <= 10)) badMilestones = true
      if (!(Number.isFinite(milestone.bonusPoints) && milestone.bonusPoints >= 0)) badMilestones = true
      // The API also refuses a milestone that grants nothing at all
      const benefit = milestone.pointMultiplier > 1 || milestone.bonusPoints > 0 || milestone.grantFreezeShield === true
      if (!benefit) badMilestones = true
    }
    if (badMilestones) issues.push('streakMilestones')
  }
  const anyRule =
    r.enableSpendRatio || r.enableOrderCount || r.enablePriceRanges || r.signupWelcomeBonusPoints > 0 || r.referralFirstOrderBonusPoints > 0
  if (cfg.isEnabled && !anyRule) issues.push('noRule')
  return issues
}

export function configToInput(config: LoyaltyConfig): SaveLoyaltyConfigInput {
  const { version: _version, updatedAtUtc: _updatedAtUtc, ...input } = config
  return structuredClone(input)
}

// Same maths as the API: net food spend is subtotal minus product discount
export function simulateOrderLoyaltyPoints(params: {
  isEnabled: boolean
  orderSubTotal: number
  productDiscountAmount: number
  completedOrdersCount: number
  activeMultiplier: number
  earningRules: LoyaltyEarningRules
}) {
  const empty = {
    netFoodSubTotal: 0,
    baseSpendPoints: 0,
    orderCountPoints: 0,
    nthMilestoneBonusPoints: 0,
    priceRangePoints: 0,
    subtotalBeforeMultiplier: 0,
    appliedMultiplier: 1,
    totalPointsAwarded: 0,
  }
  if (!params.isEnabled) return empty
  const netFoodSubTotal = Math.max(0, Math.round((params.orderSubTotal - params.productDiscountAmount) * 100) / 100)
  const multiplier = Math.max(1, Math.round(params.activeMultiplier * 100) / 100)
  const r = params.earningRules
  let baseSpendPoints = 0
  if (r.enableSpendRatio && r.currencyBlockAmount > 0 && r.pointsPerCurrencyBlock > 0 && netFoodSubTotal > 0) {
    baseSpendPoints = Math.floor(netFoodSubTotal / r.currencyBlockAmount) * r.pointsPerCurrencyBlock
  }
  let orderCountPoints = 0
  let nthMilestoneBonusPoints = 0
  if (r.enableOrderCount) {
    if (r.pointsPerOrder > 0) orderCountPoints = r.pointsPerOrder
    if (
      r.everyNthOrderMilestone !== null &&
      r.everyNthOrderMilestone >= 2 &&
      r.everyNthOrderBonusPoints > 0 &&
      params.completedOrdersCount > 0 &&
      params.completedOrdersCount % r.everyNthOrderMilestone === 0
    ) {
      nthMilestoneBonusPoints = r.everyNthOrderBonusPoints
    }
  }
  let priceRangePoints = 0
  if (r.enablePriceRanges && netFoodSubTotal > 0 && r.priceRanges.length > 0) {
    const matched = [...r.priceRanges]
      .sort((a, b) => a.minNetAmount - b.minNetAmount)
      .find((row) => netFoodSubTotal >= row.minNetAmount && (row.maxNetAmount === null || netFoodSubTotal <= row.maxNetAmount))
    // A bracket row the owner has not filled in yet carries no points, not NaN
    if (matched && Number.isFinite(matched.pointsAwarded)) priceRangePoints = matched.pointsAwarded
  }
  const subtotalBeforeMultiplier = baseSpendPoints + orderCountPoints + nthMilestoneBonusPoints + priceRangePoints
  const totalPointsAwarded = subtotalBeforeMultiplier > 0 ? Math.round(subtotalBeforeMultiplier * multiplier) : 0
  return {
    netFoodSubTotal,
    baseSpendPoints,
    orderCountPoints,
    nthMilestoneBonusPoints,
    priceRangePoints,
    subtotalBeforeMultiplier,
    appliedMultiplier: multiplier,
    totalPointsAwarded,
  }
}
