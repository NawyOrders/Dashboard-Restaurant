import { describe, expect, it } from 'vitest'
import {
  configToInput,
  emptyLoyaltyConfig,
  isLoyaltyOwner,
  normalizeRewardPayload,
  parseLoyaltyConfig,
  parseLoyaltyImageUploadUrl,
  parseLoyaltyReward,
  safeHttpsUrl,
  simulateOrderLoyaltyPoints,
  validateLoyaltyConfig,
  validateLoyaltyImageRequest,
  validateLoyaltyReward,
  type LoyaltyConfig,
  type SaveLoyaltyRewardInput,
} from './loyalty'
import { ApiError } from './types'

function validConfig(): LoyaltyConfig {
  const c = emptyLoyaltyConfig()
  c.isEnabled = true
  c.currencyValuePerPoint = 0.1
  c.earningRules.enableSpendRatio = true
  c.earningRules.pointsPerCurrencyBlock = 10
  c.earningRules.currencyBlockAmount = 10
  return c
}

const reward = (over: Partial<SaveLoyaltyRewardInput> = {}): SaveLoyaltyRewardInput => ({
  titleAr: 'خصم',
  titleEn: 'Discount',
  rewardType: 'FixedDiscountVoucher',
  pointsCost: 100,
  discountValue: 20,
  ...over,
})

describe('owner gate', () => {
  it.each([[['Owner'], true], [['RestaurantOwner'], true], [['Manager'], false], [['owner'], false], [[], false], [['Staff', 'Owner'], true]])(
    'roles %j -> %s',
    (roles, expected) => expect(isLoyaltyOwner(roles as string[])).toBe(expected),
  )
  it('is false for missing or malformed roles', () => {
    expect(isLoyaltyOwner(null)).toBe(false)
    expect(isLoyaltyOwner(undefined)).toBe(false)
    expect(isLoyaltyOwner('Owner' as unknown as string[])).toBe(false)
  })
})

describe('simulateOrderLoyaltyPoints (parity with the API formula)', () => {
  const rules = () => ({ ...validConfig().earningRules })
  const run = (over: Record<string, unknown>) =>
    simulateOrderLoyaltyPoints({ isEnabled: true, orderSubTotal: 200, productDiscountAmount: 0, completedOrdersCount: 1, activeMultiplier: 1, earningRules: rules(), ...over } as never)

  it('awards nothing when the program is off', () => {
    expect(run({ isEnabled: false }).totalPointsAwarded).toBe(0)
  })
  it('spend ratio floors whole blocks of net food spend', () => {
    expect(run({ orderSubTotal: 199.99 }).baseSpendPoints).toBe(190)
    expect(run({ orderSubTotal: 200 }).baseSpendPoints).toBe(200)
  })
  it('excludes the product discount and never goes negative', () => {
    expect(run({ orderSubTotal: 100, productDiscountAmount: 40 }).netFoodSubTotal).toBe(60)
    const r = run({ orderSubTotal: 50, productDiscountAmount: 80 })
    expect(r.netFoodSubTotal).toBe(0)
    expect(r.totalPointsAwarded).toBe(0)
  })
  it('adds per-order points and the Nth-order bonus only on multiples', () => {
    const earningRules = { ...rules(), enableSpendRatio: false, enableOrderCount: true, pointsPerOrder: 5, everyNthOrderMilestone: 5, everyNthOrderBonusPoints: 50 }
    expect(run({ earningRules, completedOrdersCount: 4 }).totalPointsAwarded).toBe(5)
    expect(run({ earningRules, completedOrdersCount: 5 }).totalPointsAwarded).toBe(55)
    expect(run({ earningRules, completedOrdersCount: 10 }).nthMilestoneBonusPoints).toBe(50)
    expect(run({ earningRules, completedOrdersCount: 0 }).nthMilestoneBonusPoints).toBe(0)
  })
  it('picks the bracket that contains the net spend, open top included', () => {
    const earningRules = {
      ...rules(),
      enableSpendRatio: false,
      enablePriceRanges: true,
      priceRanges: [
        { minNetAmount: 500.01, maxNetAmount: null, pointsAwarded: 200 },
        { minNetAmount: 100, maxNetAmount: 250, pointsAwarded: 30 },
        { minNetAmount: 250.01, maxNetAmount: 500, pointsAwarded: 80 },
      ],
    }
    expect(run({ earningRules, orderSubTotal: 99.99 }).priceRangePoints).toBe(0)
    expect(run({ earningRules, orderSubTotal: 100 }).priceRangePoints).toBe(30)
    expect(run({ earningRules, orderSubTotal: 250 }).priceRangePoints).toBe(30)
    expect(run({ earningRules, orderSubTotal: 250.01 }).priceRangePoints).toBe(80)
    expect(run({ earningRules, orderSubTotal: 99999 }).priceRangePoints).toBe(200)
  })
  it('applies the multiplier once, rounds, and never goes below 1x', () => {
    expect(run({ activeMultiplier: 1.25, orderSubTotal: 100 }).totalPointsAwarded).toBe(125)
    expect(run({ activeMultiplier: 0.2, orderSubTotal: 100 }).appliedMultiplier).toBe(1)
    expect(run({ activeMultiplier: 1.234, orderSubTotal: 100 }).totalPointsAwarded).toBe(123)
  })
  it('is monotonic in order value for a plain spend rule', () => {
    let last = -1
    for (let sub = 0; sub <= 1000; sub += 7.3) {
      const points = run({ orderSubTotal: sub }).totalPointsAwarded
      expect(points).toBeGreaterThanOrEqual(last)
      last = points
    }
  })
})

describe('validateLoyaltyConfig', () => {
  it('accepts a coherent program', () => {
    expect(validateLoyaltyConfig(configToInput(validConfig()))).toEqual([])
  })
  it('requires at least one earning rule to enable the program', () => {
    const c = validConfig()
    c.earningRules.enableSpendRatio = false
    expect(validateLoyaltyConfig(configToInput(c))).toContain('noRule')
    c.isEnabled = false
    expect(validateLoyaltyConfig(configToInput(c))).not.toContain('noRule')
    c.isEnabled = true
    c.earningRules.signupWelcomeBonusPoints = 10
    expect(validateLoyaltyConfig(configToInput(c))).toEqual([])
  })
  it.each([
    ['pointValue', (c: LoyaltyConfig) => { c.currencyValuePerPoint = 0 }],
    ['pointValue', (c: LoyaltyConfig) => { c.currencyValuePerPoint = 1000.01 }],
    ['pointValue', (c: LoyaltyConfig) => { c.currencyValuePerPoint = Number.NaN }],
    ['minPoints', (c: LoyaltyConfig) => { c.minPointsToRedeem = 0 }],
    ['minPoints', (c: LoyaltyConfig) => { c.minPointsToRedeem = 1.5 }],
    ['maxDiscount', (c: LoyaltyConfig) => { c.maxOrderDiscountPercentageFromPoints = 100.01 }],
    ['maxDiscount', (c: LoyaltyConfig) => { c.maxOrderDiscountPercentageFromPoints = 0 }],
    ['expiry', (c: LoyaltyConfig) => { c.inactivityExpiryDays = 0 }],
    ['expiry', (c: LoyaltyConfig) => { c.inactivityExpiryDays = 3651 }],
    ['names', (c: LoyaltyConfig) => { c.programNameAr = '   ' }],
    ['names', (c: LoyaltyConfig) => { c.programNameEn = 'x'.repeat(201) }],
    ['spendRatio', (c: LoyaltyConfig) => { c.earningRules.pointsPerCurrencyBlock = 0 }],
    ['spendRatio', (c: LoyaltyConfig) => { c.earningRules.currencyBlockAmount = 0 }],
    ['bonus', (c: LoyaltyConfig) => { c.earningRules.signupWelcomeBonusPoints = -1 }],
    ['baseTier', (c: LoyaltyConfig) => { c.tiers = [{ code: 'Gold', nameAr: 'a', nameEn: 'b', minLifetimePoints: 500, multiplier: 1.2 }] }],
  ])('flags %s', (issue, mutate) => {
    const c = validConfig()
    mutate(c)
    expect(validateLoyaltyConfig(configToInput(c))).toContain(issue)
  })
  it('accepts the boundary values', () => {
    const c = validConfig()
    c.currencyValuePerPoint = 1000
    c.maxOrderDiscountPercentageFromPoints = 100
    c.inactivityExpiryDays = 3650
    c.minPointsToRedeem = 1
    expect(validateLoyaltyConfig(configToInput(c))).toEqual([])
  })
  describe('order count rule', () => {
    const base = () => {
      const c = validConfig()
      c.earningRules.enableOrderCount = true
      c.earningRules.pointsPerOrder = 5
      return c
    }
    it('rejects a bonus with no milestone', () => {
      const c = base()
      c.earningRules.everyNthOrderBonusPoints = 10
      expect(validateLoyaltyConfig(configToInput(c))).toContain('orderCount')
    })
    it('rejects a milestone below 2 or without bonus points', () => {
      const c = base()
      c.earningRules.everyNthOrderMilestone = 1
      c.earningRules.everyNthOrderBonusPoints = 5
      expect(validateLoyaltyConfig(configToInput(c))).toContain('orderCount')
      c.earningRules.everyNthOrderMilestone = 3
      c.earningRules.everyNthOrderBonusPoints = 0
      expect(validateLoyaltyConfig(configToInput(c))).toContain('orderCount')
    })
    it('rejects an enabled rule that awards nothing', () => {
      const c = base()
      c.earningRules.pointsPerOrder = 0
      expect(validateLoyaltyConfig(configToInput(c))).toContain('orderCount')
    })
    it('accepts a milestone-only rule', () => {
      const c = base()
      c.earningRules.pointsPerOrder = 0
      c.earningRules.everyNthOrderMilestone = 3
      c.earningRules.everyNthOrderBonusPoints = 20
      expect(validateLoyaltyConfig(configToInput(c))).toEqual([])
    })
  })
  describe('price brackets', () => {
    const withRanges = (ranges: LoyaltyConfig['earningRules']['priceRanges']) => {
      const c = validConfig()
      c.earningRules.enablePriceRanges = true
      c.earningRules.priceRanges = ranges
      return validateLoyaltyConfig(configToInput(c))
    }
    it('accepts non-overlapping brackets with an open top, in any order', () => {
      expect(withRanges([
        { minNetAmount: 250.01, maxNetAmount: null, pointsAwarded: 80 },
        { minNetAmount: 100, maxNetAmount: 250, pointsAwarded: 30 },
      ])).toEqual([])
    })
    it.each([
      ['none', []],
      ['overlap on the edge', [{ minNetAmount: 0, maxNetAmount: 100, pointsAwarded: 1 }, { minNetAmount: 100, maxNetAmount: null, pointsAwarded: 2 }]],
      ['open bracket not last', [{ minNetAmount: 0, maxNetAmount: null, pointsAwarded: 1 }, { minNetAmount: 50, maxNetAmount: 90, pointsAwarded: 2 }]],
      ['max below min', [{ minNetAmount: 10, maxNetAmount: 5, pointsAwarded: 1 }]],
      ['zero points', [{ minNetAmount: 10, maxNetAmount: 50, pointsAwarded: 0 }]],
      ['negative min', [{ minNetAmount: -1, maxNetAmount: 50, pointsAwarded: 1 }]],
    ])('rejects %s', (_name, ranges) => {
      expect(withRanges(ranges as never)).toContain('priceRanges')
    })
  })
  describe('tiers and streaks', () => {
    const base = { code: 'Base', nameAr: 'أساسي', nameEn: 'Base', minLifetimePoints: 0, multiplier: 1 }
    const gold = { code: 'Gold', nameAr: 'ذهبي', nameEn: 'Gold', minLifetimePoints: 500, multiplier: 1.5 }
    const milestone = { requiredStreak: 3, badgeNameAr: 'شعلة', pointMultiplier: 1.5, bonusPoints: 10, grantFreezeShield: true }
    const withTiers = (tiers: LoyaltyConfig['tiers']) => {
      const c = validConfig()
      c.tiers = tiers
      return validateLoyaltyConfig(configToInput(c))
    }
    const withStreaks = (streaks: Partial<LoyaltyConfig['streaks']>) => {
      const c = validConfig()
      c.streaks = { ...c.streaks, ...streaks }
      return validateLoyaltyConfig(configToInput(c))
    }

    it('accepts a base tier and a ladder above it', () => {
      expect(withTiers([base, gold])).toEqual([])
    })
    it.each([
      ['a duplicate code in another case', [base, { ...gold, code: 'base' }]],
      ['a multiplier under 1', [base, { ...gold, multiplier: 0.5 }]],
      ['a multiplier over 10', [base, { ...gold, multiplier: 10.5 }]],
      ['a blank Arabic name', [base, { ...gold, nameAr: '  ' }]],
      ['two tiers on the same threshold', [base, { ...gold, minLifetimePoints: 0 }]],
      ['a negative threshold', [base, { ...gold, minLifetimePoints: -5 }]],
      ['a blank code', [base, { ...gold, code: ' ' }]],
    ])('flags tierCodes for %s', (_name, tiers) => {
      expect(withTiers(tiers as never)).toContain('tierCodes')
    })
    it('accepts a streak inside its window and grace bounds', () => {
      expect(withStreaks({ isEnabled: true, windowDays: 90, graceHours: 168, milestones: [milestone] })).toEqual([])
    })
    it('refuses streaks that are on with nothing to reach', () => {
      // The API answers 422 Loyalty.StreakMilestonesRequiredWhenEnabled
      expect(withStreaks({ isEnabled: true, milestones: [] })).toContain('streakMilestones')
      expect(withStreaks({ isEnabled: false, milestones: [] })).toEqual([])
    })
    it.each([[0], [91], [7.5]])('flags streakWindow for a window of %s days', (windowDays) => {
      expect(withStreaks({ isEnabled: true, windowDays })).toContain('streakWindow')
    })
    it.each([[169], [-1], [2.5]])('flags streakWindow for a grace of %s hours', (graceHours) => {
      expect(withStreaks({ isEnabled: true, graceHours })).toContain('streakWindow')
    })
    it('leaves a disabled streak alone', () => {
      expect(withStreaks({ isEnabled: false, windowDays: 400, graceHours: 400 })).toEqual([])
    })
    it('accepts a milestone that grants a shield', () => {
      expect(withStreaks({ isEnabled: true, milestones: [milestone] })).toEqual([])
    })
    it.each([
      ['a duplicate order count', [milestone, { ...milestone, badgeNameAr: 'تاني' }]],
      ['a multiplier under 1', [{ ...milestone, pointMultiplier: 0.9 }]],
      ['a negative bonus', [{ ...milestone, bonusPoints: -1 }]],
      ['a blank badge name', [{ ...milestone, badgeNameAr: '' }]],
      ['an order count of zero', [{ ...milestone, requiredStreak: 0 }]],
      ['an order count of one', [{ ...milestone, requiredStreak: 1 }]],
      ['a milestone that grants nothing', [{ requiredStreak: 5, badgeNameAr: 'شعلة', pointMultiplier: 1, bonusPoints: 0, grantFreezeShield: false }]],
    ])('flags streakMilestones for %s', (_name, milestones) => {
      expect(withStreaks({ isEnabled: true, milestones: milestones as never })).toContain('streakMilestones')
    })
    it('flags a bracket with a cell that was never filled', () => {
      const c = validConfig()
      c.earningRules.enablePriceRanges = true
      c.earningRules.priceRanges = [{ minNetAmount: 0, maxNetAmount: null, pointsAwarded: Number.NaN }]
      expect(validateLoyaltyConfig(configToInput(c))).toContain('priceRanges')
    })
  })
})

describe('reward payload rules', () => {
  it('clears fields the type must not carry', () => {
    expect(normalizeRewardPayload(reward({ rewardType: 'FreeDeliveryVoucher', menuItemId: 'x', itemSizeId: 'y', discountValue: 5, maxDiscountAmount: 9 })))
      .toMatchObject({ menuItemId: null, itemSizeId: null, discountValue: null, maxDiscountAmount: null })
    expect(normalizeRewardPayload(reward({ rewardType: 'FixedDiscountVoucher', menuItemId: 'x', maxDiscountAmount: 3 })))
      .toMatchObject({ menuItemId: null, maxDiscountAmount: null, discountValue: 20 })
    expect(normalizeRewardPayload(reward({ rewardType: 'FreeMenuItem', menuItemId: 'm', discountValue: 7, maxDiscountAmount: 7 })))
      .toMatchObject({ menuItemId: 'm', discountValue: null, maxDiscountAmount: null })
    expect(normalizeRewardPayload(reward({ rewardType: 'PercentageDiscountVoucher', discountValue: 10, maxDiscountAmount: 40, menuItemId: 'x' })))
      .toMatchObject({ menuItemId: null, discountValue: 10, maxDiscountAmount: 40 })
  })
  it('does not mutate its input', () => {
    const input = reward({ rewardType: 'FreeDeliveryVoucher', discountValue: 5 })
    normalizeRewardPayload(input)
    expect(input.discountValue).toBe(5)
  })
  it('accepts a valid voucher and a free item', () => {
    expect(() => validateLoyaltyReward(reward())).not.toThrow()
    expect(() => validateLoyaltyReward(reward({ rewardType: 'FreeMenuItem', menuItemId: 'm', discountValue: null }))).not.toThrow()
    expect(() => validateLoyaltyReward(reward({ rewardType: 'FreeDeliveryVoucher', discountValue: null }))).not.toThrow()
  })
  it.each<[string, Partial<SaveLoyaltyRewardInput>]>([
    ['blank title', { titleEn: '  ' }],
    ['title too long', { titleAr: 'x'.repeat(201) }],
    ['description too long', { descriptionEn: 'x'.repeat(501) }],
    ['zero cost', { pointsCost: 0 }],
    ['fractional cost', { pointsCost: 10.5 }],
    ['fixed without value', { discountValue: null }],
    ['fixed zero value', { discountValue: 0 }],
    ['percent over 100', { rewardType: 'PercentageDiscountVoucher', discountValue: 101 }],
    ['percent cap zero', { rewardType: 'PercentageDiscountVoucher', discountValue: 10, maxDiscountAmount: 0 }],
    ['free item without item', { rewardType: 'FreeMenuItem', discountValue: null }],
    ['free item with discount', { rewardType: 'FreeMenuItem', menuItemId: 'm', discountValue: 3 }],
    ['voucher with menu item', { menuItemId: 'm' }],
    ['free delivery with value', { rewardType: 'FreeDeliveryVoucher', discountValue: 3 }],
    ['negative minimum order', { minOrderSubTotal: -1 }],
    ['validity 0', { redemptionValidityDays: 0 }],
    ['validity too long', { redemptionValidityDays: 3651 }],
    ['per customer 0', { maxRedemptionsPerCustomer: 0 }],
    ['negative sort', { sortOrder: -1 }],
    ['unknown type', { rewardType: 'Cash' as never }],
  ])('rejects %s', (_name, over) => {
    expect(() => validateLoyaltyReward(reward(over))).toThrow(ApiError)
  })
})

describe('response parsing', () => {
  it('turns a missing or partial config into safe defaults', () => {
    const parsed = parseLoyaltyConfig({ isEnabled: true, version: 3 })
    expect(parsed.isEnabled).toBe(true)
    expect(parsed.earningRules.priceRanges).toEqual([])
    expect(parsed.tiers).toEqual([])
    expect(parsed.streaks.windowDays).toBe(7)
  })
  it('only treats a literal true as enabled', () => {
    expect(parseLoyaltyConfig({ isEnabled: 'true' }).isEnabled).toBe(false)
    expect(parseLoyaltyConfig({ isEnabled: 1 }).isEnabled).toBe(false)
  })
  it('rejects non-object payloads and malformed lists', () => {
    expect(() => parseLoyaltyConfig(null)).toThrow(ApiError)
    expect(() => parseLoyaltyConfig('x')).toThrow(ApiError)
    expect(() => parseLoyaltyConfig({ tiers: 'nope' })).toThrow(ApiError)
    expect(() => parseLoyaltyConfig({ earningRules: { priceRanges: [1] } })).toThrow(ApiError)
  })
  it('keeps tiers, brackets and streaks intact so a save sends them back', () => {
    const wire = {
      isEnabled: true,
      earningRules: { enablePriceRanges: true, priceRanges: [{ minNetAmount: 1, maxNetAmount: null, pointsAwarded: 2 }] },
      tiers: [{ code: 'Base', nameAr: 'أ', nameEn: 'B', minLifetimePoints: 0, multiplier: 1 }],
      streaks: { isEnabled: true, windowDays: 7, graceHours: 12, milestones: [{ requiredStreak: 3, badgeNameAr: 'x', pointMultiplier: 1.5, bonusPoints: 0, grantFreezeShield: true }] },
    }
    const input = configToInput(parseLoyaltyConfig(wire))
    expect(input.earningRules.priceRanges).toEqual([{ minNetAmount: 1, maxNetAmount: null, pointsAwarded: 2 }])
    expect(input.tiers).toHaveLength(1)
    expect(input.streaks.milestones[0]).toMatchObject({ requiredStreak: 3, grantFreezeShield: true })
    expect('version' in input).toBe(false)
  })
  it('configToInput returns a deep copy', () => {
    const c = validConfig()
    const input = configToInput(c)
    input.earningRules.pointsPerOrder = 99
    expect(c.earningRules.pointsPerOrder).toBe(0)
  })
  it('rejects a reward with an unknown type', () => {
    expect(() => parseLoyaltyReward({ id: 'a', rewardType: 'Cash' })).toThrow(ApiError)
    expect(() => parseLoyaltyReward({ rewardType: 'FreeDeliveryVoucher' })).toThrow(ApiError)
  })
})

describe('security: URLs and uploads', () => {
  it.each([
    ['https://cdn.example.com/a.webp', true],
    ['http://cdn.example.com/a.webp', false],
    ['javascript:alert(1)', false],
    ['data:image/svg+xml,<svg onload=alert(1)>', false],
    ['//evil.test/x.png', false],
    ['https://user:pw@cdn.example.com/a.png', false],
    ['not a url', false],
    ['', false],
  ])('safeHttpsUrl(%s)', (url, ok) => {
    expect(safeHttpsUrl(url) !== null).toBe(ok)
  })
  it('drops an unsafe imageUrl from a reward', () => {
    const r = parseLoyaltyReward({ id: 'a', rewardType: 'FreeDeliveryVoucher', imageUrl: 'javascript:alert(1)', imageKey: 'k' })
    expect(r.imageUrl).toBeNull()
    expect(r.imageKey).toBe('k')
  })
  it('refuses a non-https presigned upload address', () => {
    const wire = { objectKey: 'k', contentType: 'image/png', maximumSizeBytes: 1, expiresAtUtc: '' }
    expect(() => parseLoyaltyImageUploadUrl({ ...wire, uploadUrl: 'http://s3.test/x' })).toThrow(ApiError)
    expect(() => parseLoyaltyImageUploadUrl({ ...wire, uploadUrl: 'javascript:1' })).toThrow(ApiError)
    expect(parseLoyaltyImageUploadUrl({ ...wire, uploadUrl: 'https://s3.test/x?sig=1' }).uploadUrl).toBe('https://s3.test/x?sig=1')
  })
  it.each([
    ['image/webp', 1, true],
    ['image/png', 5 * 1024 * 1024, true],
    ['image/jpeg', 5 * 1024 * 1024 + 1, false],
    ['image/svg+xml', 100, false],
    ['text/html', 100, false],
    ['application/pdf', 100, false],
    ['image/png', 0, false],
    ['image/png', 1.5, false],
    ['image/png', -5, false],
  ])('upload request %s %d bytes -> %s', (contentType, sizeBytes, ok) => {
    const call = () => validateLoyaltyImageRequest({ fileName: 'a.png', contentType, sizeBytes })
    if (ok) expect(call).not.toThrow()
    else expect(call).toThrow(ApiError)
    expect(() => validateLoyaltyImageRequest({ fileName: ' ', contentType: 'image/png', sizeBytes: 5 })).toThrow(ApiError)
  })
})
