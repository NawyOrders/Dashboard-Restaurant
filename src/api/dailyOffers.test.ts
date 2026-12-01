import { describe, expect, it } from 'vitest'
import { ApiError } from './types'
import { parseDailyOffer, toApiTime, validateCreateDailyOffer, type CreateDailyOfferInput } from './dailyOffers'

const UUID_A = '0196d0f4-9900-7000-8000-000000009900'
const UUID_B = '0196d0f4-9900-7000-8000-000000009901'

const valid = (): CreateDailyOfferInput => ({
  titleAr: 'هابي آور',
  titleEn: 'Happy hour',
  dailyStartTime: '16:00:00',
  dailyEndTime: '18:00:00',
  startsAtUtc: '2026-12-01T00:00:00.000Z',
  endsAtUtc: '2026-12-31T00:00:00.000Z',
  discountType: 'Percentage',
  discountValue: 20,
  items: [{ menuItemId: UUID_A }],
  isEnabled: true,
  notifyCustomers: true,
})

describe('daily recurring offers', () => {
  it('accepts a valid percentage offer', () => {
    expect(() => validateCreateDailyOffer(valid())).not.toThrow()
  })

  it('rejects bad percentage, times, dates and items', () => {
    const bad: Partial<CreateDailyOfferInput>[] = [
      { discountValue: 100 },
      { discountValue: null },
      { dailyEndTime: '16:00:00' },
      { dailyStartTime: '25:00' },
      { endsAtUtc: '2026-11-01T00:00:00.000Z' },
      { titleEn: ' ' },
      { items: [] },
      { items: [{ menuItemId: UUID_A }, { menuItemId: UUID_A }] },
      { items: [{ menuItemId: 'nope' }] },
    ]
    for (const patch of bad) {
      expect(() => validateCreateDailyOffer({ ...valid(), ...patch })).toThrow(ApiError)
    }
  })

  it('needs an override price per item for fixed price offers', () => {
    const fixed = { ...valid(), discountType: 'FixedOverridePrice' as const, discountValue: null }
    expect(() => validateCreateDailyOffer({ ...fixed, items: [{ menuItemId: UUID_A }] })).toThrow(ApiError)
    expect(() => validateCreateDailyOffer({ ...fixed, items: [{ menuItemId: UUID_A, overridePrice: 49 }, { menuItemId: UUID_B, overridePrice: 59 }] })).not.toThrow()
  })

  it('pads HH:mm to HH:mm:ss', () => {
    expect(toApiTime('16:30')).toBe('16:30:00')
    expect(toApiTime('16:30:15')).toBe('16:30:15')
  })

  it('parses the backend response', () => {
    const offer = parseDailyOffer({
      id: UUID_A,
      titleAr: 'أ',
      titleEn: 'A',
      dailyStartTime: '16:00:00',
      dailyEndTime: '02:00:00',
      isOvernightWindow: true,
      startsAtUtc: '2026-12-01T00:00:00Z',
      endsAtUtc: '2026-12-31T00:00:00Z',
      discountType: 'FixedOverridePrice',
      discountValue: null,
      isEnabled: true,
      isCurrentlyActive: false,
      status: 'OutsideDailyWindow',
      items: [{ id: UUID_B, menuItemId: UUID_A, overridePrice: 40, effectivePrice: 40 }],
    })
    expect(offer.isOvernightWindow).toBe(true)
    expect(offer.status).toBe('OutsideDailyWindow')
    expect(offer.items[0].effectivePrice).toBe(40)
    expect(() => parseDailyOffer({ id: UUID_A, status: 'Weird' })).toThrow(ApiError)
  })
})
