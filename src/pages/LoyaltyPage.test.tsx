import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/types'
import { configToInput, emptyLoyaltyConfig } from '../api/loyalty'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import { loyaltyCopy } from '../manage/loyaltyText'
import { manageCopy } from '../manage/text'
import LoyaltyPage from './LoyaltyPage'

const t = translations.en
const l = loyaltyCopy.en
const c = manageCopy.en

function setup(roles: readonly string[] = ['Owner'], uploadsEnabled = false) {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  const view = render(<LoyaltyPage t={t} lang="en" api={api} roles={roles} uploadsEnabled={uploadsEnabled} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup(), ...view }
}

async function fillProgram(user: ReturnType<typeof userEvent.setup>) {
  const value = await screen.findByLabelText(l.currencyValuePerPoint)
  await user.clear(value)
  await user.type(value, '0.1')
  await user.click(screen.getByRole('switch', { name: l.spendRatio }))
  await user.clear(screen.getByLabelText(l.pointsPerBlock))
  await user.type(screen.getByLabelText(l.pointsPerBlock), '10')
  await user.clear(screen.getByLabelText(l.blockAmount))
  await user.type(screen.getByLabelText(l.blockAmount), '10')
}

// The API takes the whole program in one PUT, so the save sits in the card that
// has an edit; a test that edited one card therefore has exactly one on the page.
function saveButton() {
  const buttons = screen.queryAllByRole('button', { name: l.save })
  if (buttons.length === 0) throw new Error('no card offered a save button')
  return buttons[0]
}
const card = (name: string) => screen.getByRole('region', { name })

afterEach(() => vi.unstubAllGlobals())

describe('loyalty page access', () => {
  it.each([[['Manager']], [['Staff']], [[]], [['owner']]])('shows the owner-only message and never calls the API for roles %j', (roles) => {
    const api = createMockApi({ latencyMs: 0 })
    const spy = vi.spyOn(api, 'getLoyaltyConfig')
    render(<LoyaltyPage t={t} lang="en" api={api} roles={roles} uploadsEnabled={false} onToast={() => {}} />)
    expect(screen.getByText(l.ownerOnly)).toBeInTheDocument()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(spy).not.toHaveBeenCalled()
  })

  it.each(['Owner', 'RestaurantOwner'])('opens for %s', async (role) => {
    setup([role])
    expect(await screen.findByRole('tab', { name: l.tabProgram })).toBeInTheDocument()
  })

  it('shows a retry panel when the config cannot be loaded', async () => {
    const api = createMockApi({ latencyMs: 0 })
    vi.spyOn(api, 'getLoyaltyConfig').mockRejectedValueOnce(new ApiError('service'))
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled={false} onToast={() => {}} />)
    // The panel names the reason the adapter reported, not a generic line.
    expect(await screen.findByText('The server hit a problem. Try again in a moment.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: c.retry }))
    expect(await screen.findByRole('tab', { name: l.tabProgram })).toBeInTheDocument()
  })
})

describe('program tab per-card save', () => {
  it('offers a save in the card that was edited and in no other card', async () => {
    const { user } = setup()
    const value = await screen.findByLabelText(l.currencyValuePerPoint)
    expect(screen.queryByRole('button', { name: l.save })).toBeNull()
    await user.clear(value)
    await user.type(value, '0.1')
    expect(within(card(l.guardrails)).getByRole('button', { name: l.save })).toBeInTheDocument()
    expect(within(card(l.names)).queryByRole('button', { name: l.save })).toBeNull()
    expect(within(card(l.earning)).queryByRole('button', { name: l.save })).toBeNull()
    expect(within(card(l.tiers)).queryByRole('button', { name: l.save })).toBeNull()
  })

  it('sends the whole program once from one card, then every button is gone', async () => {
    const { user, api, onToast } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.clear(screen.getByLabelText(l.minPointsToRedeem))
    await user.type(screen.getByLabelText(l.minPointsToRedeem), '250')
    // Two cards are dirty, so both offer a save; one press saves all of it once.
    expect(screen.queryAllByRole('button', { name: l.save })).toHaveLength(2)
    await user.click(within(card(l.guardrails)).getByRole('button', { name: l.save }))
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(l.saved))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0]).toMatchObject({
      currencyValuePerPoint: 0.1,
      minPointsToRedeem: 250,
      earningRules: { enableSpendRatio: true, pointsPerCurrencyBlock: 10, currencyBlockAmount: 10 },
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: l.save })).toBeNull())
  })

  it('sends nothing more when the same button is pressed twice', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig').mockReturnValue(new Promise(() => {}))
    const value = await screen.findByLabelText(l.currencyValuePerPoint)
    await user.clear(value)
    await user.type(value, '0.1')
    const button = within(card(l.guardrails)).getByRole('button', { name: l.save })
    await user.click(button)
    await user.click(button)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('keeps the button and sends nothing while a field in that card is invalid, and jumps to it', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await screen.findByLabelText(l.currencyValuePerPoint)
    // A valid edit makes the card dirty; the untouched point value is the problem.
    await user.clear(screen.getByLabelText(l.minPointsToRedeem))
    await user.type(screen.getByLabelText(l.minPointsToRedeem), '150')
    await user.click(within(card(l.guardrails)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.pointValue)).toBeInTheDocument()
    // The message is inside the card that owns the field, next to its own save.
    expect(within(card(l.guardrails)).getByRole('alert')).toBe(alert)
    expect(within(card(l.names)).queryByRole('alert')).toBeNull()
    expect(save).not.toHaveBeenCalled()
    expect(within(card(l.guardrails)).getByRole('button', { name: l.save })).toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByLabelText(l.currencyValuePerPoint))
  })
})

describe('program tab', () => {
  it('starts off, refuses to enable before the first save and says why', async () => {
    const { user, onToast, api } = setup()
    expect(await screen.findByText(l.disabledHint)).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: l.enabled }))
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(l.notConfigured))
    expect((await api.getLoyaltyConfig()).isEnabled).toBe(false)
  })

  it('shows what is wrong and does not send an invalid program', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await screen.findByLabelText(l.currencyValuePerPoint)
    // Edit one valid field so the card offers its save, then press it: the
    // untouched point value is what makes the program invalid.
    await user.clear(screen.getByLabelText(l.minPointsToRedeem))
    await user.type(screen.getByLabelText(l.minPointsToRedeem), '150')
    await user.click(saveButton())
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.pointValue)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('saves a valid program, then enables it from the header switch', async () => {
    const { user, api, onToast } = setup()
    await fillProgram(user)
    await user.click(saveButton())
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(l.saved))
    const saved = await api.getLoyaltyConfig()
    expect(saved).toMatchObject({ version: 1, currencyValuePerPoint: 0.1 })
    expect(saved.earningRules).toMatchObject({ enableSpendRatio: true, pointsPerCurrencyBlock: 10, currencyBlockAmount: 10 })
    await user.click(screen.getByRole('switch', { name: l.enabled }))
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(l.statusSaved))
    expect((await api.getLoyaltyConfig()).isEnabled).toBe(true)
    expect(screen.queryByText(l.disabledHint)).toBeNull()
  })

  it('shows the point value badge and a live points preview', async () => {
    const { user } = setup()
    await fillProgram(user)
    expect(screen.getByTestId('sim-points')).toHaveTextContent('200')
    fireEvent.change(screen.getByLabelText(l.simDiscount), { target: { value: '100' } })
    expect(screen.getByTestId('sim-points')).toHaveTextContent('100')
    fireEvent.change(screen.getByLabelText(l.simSubtotal), { target: { value: '' } })
    expect(screen.getByTestId('sim-points')).toHaveTextContent('0')
  })

  it('shows the saved point value in the header badge', async () => {
    const { user } = setup()
    await fillProgram(user)
    expect(screen.getByText(l.pointValue('0'))).toBeInTheDocument()
    await user.click(saveButton())
    expect(await screen.findByText(l.pointValue('10'))).toBeInTheDocument()
  })

  it('sends tiers, brackets and streaks back exactly as loaded', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const seed = configToInput(emptyLoyaltyConfig())
    seed.currencyValuePerPoint = 0.2
    seed.earningRules.enableSpendRatio = true
    seed.earningRules.pointsPerCurrencyBlock = 1
    seed.earningRules.currencyBlockAmount = 1
    seed.earningRules.enablePriceRanges = true
    seed.earningRules.priceRanges = [{ minNetAmount: 100, maxNetAmount: null, pointsAwarded: 40 }]
    seed.tiers = [{ code: 'Base', nameAr: 'أساسي', nameEn: 'Base', minLifetimePoints: 0, multiplier: 1 }]
    seed.streaks = { isEnabled: true, windowDays: 7, graceHours: 12, milestones: [{ requiredStreak: 3, badgeNameAr: 'ش', pointMultiplier: 1.5, bonusPoints: 10, grantFreezeShield: true }] }
    await api.saveLoyaltyConfig(seed)
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled={false} onToast={() => {}} />)
    const name = await screen.findByLabelText(l.programNameEn)
    await user.clear(name)
    await user.type(name, 'Club')
    await user.click(saveButton())
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    const sent = save.mock.calls[0][0]
    expect(sent.programNameEn).toBe('Club')
    expect(sent.earningRules.priceRanges).toEqual(seed.earningRules.priceRanges)
    expect(sent.tiers).toEqual(seed.tiers)
    expect(sent.streaks).toEqual(seed.streaks)
    expect('version' in sent).toBe(false)
  })

  it('forces the Nth-order bonus to 0 when there is no milestone', async () => {
    const { user, api } = setup()
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.orderCount }))
    await user.clear(screen.getByLabelText(l.pointsPerOrder))
    await user.type(screen.getByLabelText(l.pointsPerOrder), '5')
    await user.type(screen.getByLabelText(l.nthMilestone), '3')
    await user.clear(screen.getByLabelText(l.nthBonus))
    await user.type(screen.getByLabelText(l.nthBonus), '40')
    await user.clear(screen.getByLabelText(l.nthMilestone))
    expect(screen.getByLabelText(l.nthBonus)).toBeDisabled()
    await user.click(saveButton())
    await waitFor(async () => expect((await api.getLoyaltyConfig()).version).toBe(1))
    const saved = await api.getLoyaltyConfig()
    expect(saved.earningRules).toMatchObject({ everyNthOrderMilestone: null, everyNthOrderBonusPoints: 0, pointsPerOrder: 5 })
  })

  it('reloads and reports a 409 in the card that was pressed', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const onToast = vi.fn()
    const get = vi.spyOn(api, 'getLoyaltyConfig')
    vi.spyOn(api, 'saveLoyaltyConfig').mockRejectedValueOnce(new ApiError('conflict'))
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled={false} onToast={onToast} />)
    await fillProgram(user)
    await user.click(within(card(l.guardrails)).getByRole('button', { name: l.save }))
    // The message stays with the button after the reload it triggers.
    expect(await screen.findByText(l.conflict)).toBeInTheDocument()
    expect(within(card(l.guardrails)).getByText(l.conflict)).toBeInTheDocument()
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThanOrEqual(2))
    expect(onToast).not.toHaveBeenCalledWith(l.conflict)
  })

  it('shows a generic error, not server text, when saving fails', async () => {
    const api = createMockApi({ latencyMs: 0 })
    vi.spyOn(api, 'saveLoyaltyConfig').mockRejectedValueOnce(new ApiError('service', { 'Loyalty.X': 'SQL stack trace' }))
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled={false} onToast={() => {}} />)
    await fillProgram(user)
    await user.click(saveButton())
    expect(await screen.findByText(c.saveError)).toBeInTheDocument()
    expect(screen.queryByText(/SQL stack trace/)).toBeNull()
  })
})

describe('program tab save failures', () => {
  const guardrailsSave = () => within(card(l.guardrails)).getByRole('button', { name: l.save })

  it('shows a failed save by the button that was pressed, and nowhere else', async () => {
    const { user, api } = setup()
    vi.spyOn(api, 'saveLoyaltyConfig').mockRejectedValueOnce(new ApiError('service'))
    await fillProgram(user)
    await user.click(guardrailsSave())
    const alerts = await screen.findAllByRole('alert')
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toBe(within(card(l.guardrails)).getByRole('alert'))
    expect(within(alerts[0]).getByText(c.saveError)).toBeInTheDocument()
  })

  it('clears the failure on a retry from the same card and then saves', async () => {
    const { user, api, onToast } = setup()
    vi.spyOn(api, 'saveLoyaltyConfig').mockRejectedValueOnce(new ApiError('service'))
    await fillProgram(user)
    await user.click(guardrailsSave())
    expect(await within(card(l.guardrails)).findByRole('alert')).toHaveTextContent(c.saveError)
    await user.click(guardrailsSave())
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(l.saved))
    expect(screen.queryByText(c.saveError)).toBeNull()
    expect(within(card(l.guardrails)).queryByRole('alert')).toBeNull()
  })

  it('keeps the failure by the pressed button when the bad field is in another card, and jumps to it', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await screen.findByLabelText(l.currencyValuePerPoint)
    await user.clear(screen.getByLabelText(l.programNameAr))
    await user.clear(screen.getByLabelText(l.minPointsToRedeem))
    await user.type(screen.getByLabelText(l.minPointsToRedeem), '150')
    await user.click(guardrailsSave())
    expect(within(card(l.guardrails)).getByRole('alert')).toHaveTextContent(c.saveError)
    expect(within(card(l.names)).getByRole('alert')).toHaveTextContent(l.issues.names)
    expect(save).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByLabelText(l.programNameAr))
  })
})

describe('program rules: brackets, tiers and streaks', () => {
  it('saves a bracket that leaves its top open', async () => {
    const { user, api } = setup()
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.priceRangesEnabled }))
    await user.type(screen.getByLabelText(l.priceRangeMin), '100')
    await user.type(screen.getByLabelText(l.priceRangePoints), '40')
    await user.click(saveButton())
    await waitFor(async () => expect((await api.getLoyaltyConfig()).version).toBe(1))
    const saved = await api.getLoyaltyConfig()
    expect(saved.earningRules.enablePriceRanges).toBe(true)
    expect(saved.earningRules.priceRanges).toEqual([{ minNetAmount: 100, maxNetAmount: null, pointsAwarded: 40 }])
  })

  it('keeps overlapping brackets from being saved and names the rule', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.priceRangesEnabled }))
    await user.type(screen.getAllByLabelText(l.priceRangeMin)[0], '0')
    await user.type(screen.getAllByLabelText(l.priceRangeMax)[0], '100')
    await user.type(screen.getAllByLabelText(l.priceRangePoints)[0], '10')
    await user.click(screen.getByRole('button', { name: l.addPriceRange }))
    await user.type(screen.getAllByLabelText(l.priceRangeMin)[1], '100')
    await user.type(screen.getAllByLabelText(l.priceRangeMax)[1], '200')
    await user.type(screen.getAllByLabelText(l.priceRangePoints)[1], '20')
    await user.click(within(card(l.priceRanges)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.priceRanges)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps a bracket cell that was left empty from saving as zero', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.priceRangesEnabled }))
    await user.type(screen.getByLabelText(l.priceRangeMin), '100')
    await user.click(within(card(l.priceRanges)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.priceRanges)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('saves a base tier and a tier above it', async () => {
    const { user, api } = setup()
    await fillProgram(user)
    await user.click(screen.getByRole('button', { name: l.addTier }))
    await user.type(screen.getByLabelText(l.tierCode), 'Base')
    await user.type(screen.getByLabelText(l.tierNameAr), 'أساسي')
    await user.click(screen.getByRole('button', { name: l.addTier }))
    await user.type(screen.getAllByLabelText(l.tierCode)[1], 'Gold')
    await user.type(screen.getAllByLabelText(l.tierNameAr)[1], 'ذهبي')
    await user.type(screen.getAllByLabelText(l.tierMin)[1], '500')
    await user.clear(screen.getAllByLabelText(l.tierMultiplier)[1])
    await user.type(screen.getAllByLabelText(l.tierMultiplier)[1], '1.5')
    await user.click(saveButton())
    await waitFor(async () => expect((await api.getLoyaltyConfig()).version).toBe(1))
    expect((await api.getLoyaltyConfig()).tiers).toEqual([
      { code: 'Base', nameAr: 'أساسي', nameEn: '', minLifetimePoints: 0, multiplier: 1 },
      { code: 'Gold', nameAr: 'ذهبي', nameEn: '', minLifetimePoints: 500, multiplier: 1.5 },
    ])
  })

  it('refuses two tiers with the same code', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.click(screen.getByRole('button', { name: l.addTier }))
    await user.type(screen.getByLabelText(l.tierCode), 'Gold')
    await user.type(screen.getByLabelText(l.tierNameAr), 'أساسي')
    await user.click(screen.getByRole('button', { name: l.addTier }))
    await user.type(screen.getAllByLabelText(l.tierCode)[1], 'Gold')
    await user.type(screen.getAllByLabelText(l.tierNameAr)[1], 'تاني')
    await user.type(screen.getAllByLabelText(l.tierMin)[1], '500')
    await user.click(within(card(l.tiers)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.tierCodes)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('saves a streak window with a milestone that grants a shield', async () => {
    const { user, api } = setup()
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.streaksEnabled }))
    await user.clear(screen.getByLabelText(l.streakWindow))
    await user.type(screen.getByLabelText(l.streakWindow), '14')
    await user.type(screen.getByLabelText(l.streakGrace), '24')
    await user.click(screen.getByRole('button', { name: l.addMilestone }))
    await user.type(screen.getByLabelText(l.milestoneOrders), '3')
    await user.type(screen.getByLabelText(l.milestoneBadgeAr), 'شعلة')
    await user.clear(screen.getByLabelText(l.milestoneMultiplier))
    await user.type(screen.getByLabelText(l.milestoneMultiplier), '1.5')
    await user.clear(screen.getByLabelText(l.milestoneBonus))
    await user.type(screen.getByLabelText(l.milestoneBonus), '20')
    await user.click(screen.getByRole('switch', { name: `${l.milestoneShield} 1` }))
    await user.click(saveButton())
    await waitFor(async () => expect((await api.getLoyaltyConfig()).version).toBe(1))
    expect((await api.getLoyaltyConfig()).streaks).toEqual({
      isEnabled: true,
      windowDays: 14,
      graceHours: 24,
      milestones: [
        { requiredStreak: 3, badgeNameAr: 'شعلة', pointMultiplier: 1.5, bonusPoints: 20, grantFreezeShield: true },
      ],
    })
  })

  it('refuses to save streaks with no milestone', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.streaksEnabled }))
    await user.click(within(card(l.streaks)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.streakMilestones)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('refuses a streak window outside 1 to 90 days', async () => {
    const { user, api } = setup()
    const save = vi.spyOn(api, 'saveLoyaltyConfig')
    await fillProgram(user)
    await user.click(screen.getByRole('switch', { name: l.streaksEnabled }))
    await user.clear(screen.getByLabelText(l.streakWindow))
    await user.type(screen.getByLabelText(l.streakWindow), '200')
    await user.click(within(card(l.streaks)).getByRole('button', { name: l.save }))
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(l.issues.streakWindow)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })
})

describe('rewards tab', () => {
  async function openRewards(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
  }

  async function createVoucher(user: ReturnType<typeof userEvent.setup>, title = '10 off') {
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.type(screen.getByLabelText(l.titleAr), 'خصم')
    await user.type(screen.getByLabelText(l.titleEn), title)
    await user.type(screen.getByLabelText(l.pointsCost), '100')
    await user.type(screen.getByLabelText(l.discountAmount), '10')
    await user.click(screen.getByRole('button', { name: c.save }))
  }

  it('starts empty, creates a voucher and lists it from API data', async () => {
    const { user, api, onToast } = setup()
    await openRewards(user)
    expect(await screen.findByText(l.rewardsEmpty)).toBeInTheDocument()
    await createVoucher(user)
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(c.saved))
    expect(await screen.findByText('10 off')).toBeInTheDocument()
    expect((await api.listLoyaltyRewards())[0]).toMatchObject({ rewardType: 'FixedDiscountVoucher', discountValue: 10, pointsCost: 100, menuItemId: null })
  })

  it('renders hostile titles as plain text', async () => {
    const { user } = setup()
    await openRewards(user)
    await createVoucher(user, '<img src=x onerror=alert(1)>')
    const text = await screen.findByText('<img src=x onerror=alert(1)>')
    expect(text.querySelector('img')).toBeNull()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })

  it('clears leftover fields when the reward type changes before saving', async () => {
    const { user, api } = setup()
    await openRewards(user)
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.selectOptions(screen.getByLabelText(l.rewardType), 'PercentageDiscountVoucher')
    await user.type(screen.getByLabelText(l.titleAr), 'ت')
    await user.type(screen.getByLabelText(l.titleEn), 'Switch')
    await user.type(screen.getByLabelText(l.pointsCost), '50')
    await user.type(screen.getByLabelText(l.discountPercent), '15')
    await user.type(screen.getByLabelText(l.maxDiscountAmount), '40')
    await user.selectOptions(screen.getByLabelText(l.rewardType), 'FreeDeliveryVoucher')
    expect(screen.queryByLabelText(l.discountPercent)).toBeNull()
    await user.click(screen.getByRole('button', { name: c.save }))
    await waitFor(async () => expect(await api.listLoyaltyRewards()).toHaveLength(1))
    expect((await api.listLoyaltyRewards())[0]).toMatchObject({ rewardType: 'FreeDeliveryVoucher', discountValue: null, maxDiscountAmount: null, menuItemId: null })
  })

  it('does not send a percentage over 100 and says what to check', async () => {
    const { user, api } = setup()
    const create = vi.spyOn(api, 'createLoyaltyReward')
    await openRewards(user)
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.selectOptions(screen.getByLabelText(l.rewardType), 'PercentageDiscountVoucher')
    await user.type(screen.getByLabelText(l.titleAr), 'ت')
    await user.type(screen.getByLabelText(l.titleEn), 'Big')
    await user.type(screen.getByLabelText(l.pointsCost), '50')
    await user.type(screen.getByLabelText(l.discountPercent), '150')
    await user.click(screen.getByRole('button', { name: c.save }))
    expect(await screen.findByText(l.invalidReward)).toBeInTheDocument()
    expect(await api.listLoyaltyRewards()).toHaveLength(0)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('requires an item for a free-item reward', async () => {
    const { user, api } = setup()
    await openRewards(user)
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.selectOptions(screen.getByLabelText(l.rewardType), 'FreeMenuItem')
    await user.type(screen.getByLabelText(l.titleAr), 'ت')
    await user.type(screen.getByLabelText(l.titleEn), 'Free')
    await user.type(screen.getByLabelText(l.pointsCost), '50')
    await user.click(screen.getByRole('button', { name: c.save }))
    expect(await screen.findByText(l.invalidReward)).toBeInTheDocument()
    expect(await api.listLoyaltyRewards()).toHaveLength(0)
  })

  it('toggles active, edits and deletes only after a second tap', async () => {
    const { user, api } = setup()
    await openRewards(user)
    await createVoucher(user)
    const sw = await screen.findByRole('switch', { name: `${l.active}: 10 off` })
    await user.click(sw)
    await waitFor(async () => expect((await api.listLoyaltyRewards())[0].isActive).toBe(false))
    await user.click(screen.getByRole('button', { name: c.edit }))
    const title = screen.getByLabelText(l.titleEn)
    await user.clear(title)
    await user.type(title, '20 off')
    await user.click(screen.getByRole('button', { name: c.save }))
    expect(await screen.findByText('20 off')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: c.edit }))
    await user.click(screen.getByRole('button', { name: c.delete }))
    expect(await api.listLoyaltyRewards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: l.confirmDelete }))
    await waitFor(async () => expect(await api.listLoyaltyRewards()).toHaveLength(0))
  })

  it('keeps the existing image key (never the url) when editing without a new photo', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const created = await api.createLoyaltyReward({ titleAr: 'ت', titleEn: 'With photo', rewardType: 'FreeDeliveryVoucher', pointsCost: 10, imageKey: 'tenant/loyalty/a.webp' })
    const update = vi.spyOn(api, 'updateLoyaltyReward')
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled onToast={() => {}} />)
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
    await user.click(await screen.findByRole('button', { name: c.edit }))
    await user.click(screen.getByRole('button', { name: c.save }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0][0]).toBe(created.id)
    expect(update.mock.calls[0][1].imageKey).toBe('tenant/loyalty/a.webp')
  })

  it('uploads straight to the signed address with no bearer header, then saves the object key', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const create = vi.spyOn(api, 'createLoyaltyReward')
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled onToast={() => {}} />)
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.type(screen.getByLabelText(l.titleAr), 'ت')
    await user.type(screen.getByLabelText(l.titleEn), 'Photo')
    await user.type(screen.getByLabelText(l.pointsCost), '10')
    await user.type(screen.getByLabelText(l.discountAmount), '5')
    const file = new File([new Uint8Array(1024)], 'a.webp', { type: 'image/webp' })
    await user.upload(screen.getByLabelText(l.image), file)
    await user.click(screen.getByRole('button', { name: c.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/^https:\/\/uploads\.example\.test\/tenants\/mock\/loyalty\/rewards\//)
    expect(init.method).toBe('PUT')
    expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i)
    expect(create.mock.calls[0][0].imageKey).toMatch(/^tenants\/mock\/loyalty\/rewards\/\d+\.webp$/)
  })

  it('does not save the reward when the upload fails', async () => {
    const api = createMockApi({ latencyMs: 0 })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 403 })))
    const create = vi.spyOn(api, 'createLoyaltyReward')
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled onToast={() => {}} />)
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.type(screen.getByLabelText(l.titleAr), 'ت')
    await user.type(screen.getByLabelText(l.titleEn), 'Photo')
    await user.type(screen.getByLabelText(l.pointsCost), '10')
    await user.type(screen.getByLabelText(l.discountAmount), '5')
    await user.upload(screen.getByLabelText(l.image), new File([new Uint8Array(10)], 'a.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: c.save }))
    expect(await screen.findByText(l.imageFailed)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ['image/svg+xml', 'a.svg', 100],
    ['text/html', 'a.html', 100],
    ['image/png', 'big.png', 5 * 1024 * 1024 + 1],
  ])('rejects a %s file before any request', async (type, name, size) => {
    const api = createMockApi({ latencyMs: 0 })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const upload = vi.spyOn(api, 'createLoyaltyImageUploadUrl')
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled onToast={() => {}} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    // fireEvent skips the accept filter so the page's own check is what is tested
    fireEvent.change(screen.getByLabelText(l.image), { target: { files: [new File([new Uint8Array(Math.min(size, 10))], name, { type })].map((f) => Object.defineProperty(f, 'size', { value: size })) } })
    expect(await screen.findByText(l.imageBad)).toBeInTheDocument()
    expect(upload).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('adds the Arabic copy for every English key', () => {
    const ar = loyaltyCopy.ar
    const en = loyaltyCopy.en
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort())
    for (const key of Object.keys(en.issues)) expect((ar.issues as Record<string, string>)[key]).toBeTruthy()
    for (const key of Object.keys(en.rewardTypes)) expect((ar.rewardTypes as Record<string, string>)[key]).toBeTruthy()
  })
})

describe('rewards filter, card delete and the upgraded simulator', () => {
  async function openRewards(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('tab', { name: l.tabRewards }))
  }

  it('narrows the list by the filter and asks the API for it', async () => {
    const api = createMockApi({ latencyMs: 0 })
    await api.createLoyaltyReward({ titleAr: 'أ', titleEn: 'On', rewardType: 'FreeDeliveryVoucher', pointsCost: 10, isActive: true })
    await api.createLoyaltyReward({ titleAr: 'ب', titleEn: 'Off', rewardType: 'FreeDeliveryVoucher', pointsCost: 20, isActive: false })
    const list = vi.spyOn(api, 'listLoyaltyRewards')
    const user = userEvent.setup()
    render(<LoyaltyPage t={t} lang="en" api={api} roles={['Owner']} uploadsEnabled={false} onToast={() => {}} />)
    await openRewards(user)
    expect(await screen.findByText('On')).toBeInTheDocument()
    expect(screen.getByText('Off')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: `${l.rewardsFilters.inactive} (1)` }))
    await waitFor(() => expect(screen.queryByText('On')).toBeNull())
    expect(screen.getByText('Off')).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith(false)
  })

  it('deletes a reward from its card after a second tap', async () => {
    const { user, api, onToast } = setup()
    await openRewards(user)
    await user.click(await screen.findByRole('button', { name: l.rewardsAdd }))
    await user.type(screen.getByLabelText(l.titleAr), 'خصم')
    await user.type(screen.getByLabelText(l.titleEn), '10 off')
    await user.type(screen.getByLabelText(l.pointsCost), '100')
    await user.type(screen.getByLabelText(l.discountAmount), '10')
    await user.click(screen.getByRole('button', { name: c.save }))
    const remove = await screen.findByRole('button', { name: `${l.remove} 10 off` })
    await user.click(remove)
    expect(await api.listLoyaltyRewards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: `${l.remove} 10 off` }))
    await waitFor(async () => expect(await api.listLoyaltyRewards()).toHaveLength(0))
    expect(onToast).toHaveBeenCalledWith(l.rewardDeleted)
  })

  it('applies the multiplier and reports the effective cashback', async () => {
    const { user } = setup()
    await fillProgram(user)
    expect(screen.getByTestId('sim-points')).toHaveTextContent('200')
    fireEvent.change(screen.getByLabelText(l.simMultiplier), { target: { value: '1.5' } })
    expect(screen.getByTestId('sim-points')).toHaveTextContent('300')
    expect(screen.getByTestId('sim-margin')).toHaveTextContent('15.00%')
    fireEvent.change(screen.getByLabelText(l.simMultiplier), { target: { value: '0' } })
    expect(screen.getByTestId('sim-points')).toHaveTextContent('200')
  })
})
