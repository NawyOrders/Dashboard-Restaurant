import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { canOpenPage } from '../pageAccess'
import type { Api } from '../api'
import { ApiError } from '../api/types'
import type { MenuItem } from '../api/types'
import {
  configToInput,
  LOYALTY_IMAGE_MAX_BYTES,
  LOYALTY_IMAGE_TYPES,
  LOYALTY_REWARD_TYPES,
  simulateOrderLoyaltyPoints,
  validateLoyaltyConfig,
  type LoyaltyConfig,
  type LoyaltyIssue,
  type LoyaltyReward,
  type LoyaltyRewardType,
  type SaveLoyaltyConfigInput,
  type SaveLoyaltyRewardInput,
} from '../api/loyalty'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { CloseIcon, CoinsIcon, EditIcon, PlusIcon, SpinnerIcon } from '../icons'
import { BTN_EDIT, BTN_GHOST, BTN_PRIMARY, btnDanger, EmptyPanel, ErrorPanel, Field, INPUT, LoadingPanel, Pill, Switch } from '../manage/kit'
import { loyaltyCopy } from '../manage/loyaltyText'
import { manageCopy } from '../manage/text'
import { describeLoadError } from '../loadError'

export type LoyaltyPageProps = {
  t: T
  lang: Lang
  api: Api
  roles: readonly string[]
  uploadsEnabled: boolean
  onToast: (message: string, kind?: 'success' | 'error') => void
}

type Tab = 'program' | 'rewards'
type CardKey = 'names' | 'guardrails' | 'earning' | 'priceRanges' | 'tiers' | 'streaks'

// Which card a validation problem belongs to, and the field the page jumps to
const CARD_OF_ISSUE: Record<LoyaltyIssue, CardKey> = {
  names: 'names',
  pointValue: 'guardrails', minPoints: 'guardrails', maxDiscount: 'guardrails', expiry: 'guardrails',
  spendRatio: 'earning', orderCount: 'earning', bonus: 'earning', noRule: 'earning',
  priceRanges: 'priceRanges',
  baseTier: 'tiers', tierCodes: 'tiers',
  streakWindow: 'streaks', streakMilestones: 'streaks',
}
const FIRST_FIELD_OF_ISSUE: Record<LoyaltyIssue, string> = {
  names: 'loy-name-ar',
  pointValue: 'loy-value', minPoints: 'loy-min', maxDiscount: 'loy-max', expiry: 'loy-expiry',
  spendRatio: 'loy-ppb', orderCount: 'loy-nth', bonus: 'loy-signup', noRule: 'loy-signup',
  priceRanges: 'pr-min-0',
  baseTier: 'tier-code-0', tierCodes: 'tier-code-0',
  streakWindow: 'streak-window', streakMilestones: 'ms-orders-0',
}
type RewardsFilter = 'all' | 'active' | 'inactive'
const REWARDS_FILTERS: readonly RewardsFilter[] = ['all', 'active', 'inactive']

const TONES: Record<LoyaltyRewardType, 'good' | 'gold' | 'muted' | 'bad'> = {
  FreeMenuItem: 'good',
  FixedDiscountVoucher: 'gold',
  PercentageDiscountVoucher: 'gold',
  FreeDeliveryVoucher: 'muted',
}

// A blank box means "none"; anything else must be a number.
function optionalNumber(value: string): number | null | 'bad' {
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : 'bad'
}

function numberOr(value: string, fallback: number): number {
  const n = Number(value)
  return value.trim() !== '' && Number.isFinite(n) ? n : fallback
}

// A blank or unreadable cell stays NaN so validation names it, instead of
// quietly becoming a zero the owner never typed.
function numberOrNaN(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return Number.NaN
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : Number.NaN
}

export default function LoyaltyPage({ t, lang, api, roles, uploadsEnabled, onToast }: LoyaltyPageProps) {
  const c = manageCopy[lang]
  const l = loyaltyCopy[lang]
  const owner = canOpenPage('loyalty', null, roles)
  const [tab, setTab] = useState<Tab>('program')
  // A failed save is reported in the card whose button was pressed, not on the page
  const [failure, setFailure] = useState<{ card: CardKey; message: string } | null>(null)
  const [config, setConfig] = useState<LoyaltyConfig | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    if (!owner) return
    let cancelled = false
    setState('loading')
    api
      .getLoyaltyConfig()
      .then((next) => {
        if (cancelled) return
        setConfig(next)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (!cancelled) { setLoadFailure(caught); setState('error') }
      })
    return () => {
      cancelled = true
    }
  }, [api, owner, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  const toggleStatus = async () => {
    if (!config || switching) return
    setSwitching(true)
    try {
      setConfig(await api.setLoyaltyStatus(!config.isEnabled))
      onToast(l.statusSaved)
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'conflict') {
        onToast(l.conflict)
        reload()
      } else if (cause instanceof ApiError && cause.code === 'validation') {
        onToast(config.version === 0 ? l.notConfigured : l.issues.noRule)
      } else {
        onToast(c.saveError, 'error')
      }
    } finally {
      setSwitching(false)
    }
  }

  if (!owner) return <EmptyPanel text={l.ownerOnly} />

  const pointEgp = config ? (config.currencyValuePerPoint * 100).toFixed(2).replace(/\.00$/, '') : '0'

  return (
    <div>
      <PageHeading
        title={l.title}
        subtitle={l.subtitle}
        action={
          config && (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2 shadow-card">
              <CoinsIcon className="h-5 w-5 text-gold-800" />
              <span dir="auto" className="text-sm font-extrabold text-stone-800">{l.pointValue(pointEgp)}</span>
              <Switch checked={config.isEnabled} label={l.enabled} disabled={switching} onChange={() => void toggleStatus()} />
            </div>
          )
        }
      />
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && config && (
        <>
          {!config.isEnabled && <p className="mb-4 rounded-xl bg-gold-50 px-3 py-2 text-sm font-bold text-gold-800">{l.disabledHint}</p>}
          <div role="tablist" className="mb-5 inline-flex items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-card">
            {(['program', 'rewards'] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-9 rounded-lg px-4 text-xs font-bold transition-colors ${
                  tab === key ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-500 hover:bg-cream-50 hover:text-ink-900'
                }`}
              >
                {key === 'program' ? l.tabProgram : l.tabRewards}
              </button>
            ))}
          </div>
          {tab === 'program' && (
            <ProgramTab
              key={config.version}
              lang={lang}
              api={api}
              config={config}
              failure={failure}
              onFailure={setFailure}
              onSaved={(next) => {
                setFailure(null)
                setConfig(next)
                onToast(l.saved)
              }}
              onConflict={(card) => {
                setFailure({ card, message: l.conflict })
                reload()
              }}
            />
          )}
          {tab === 'rewards' && <RewardsTab t={t} lang={lang} api={api} uploadsEnabled={uploadsEnabled} onToast={onToast} />}
        </>
      )}
    </div>
  )
}

type PriceRangeDraft = { minNetAmount: string; maxNetAmount: string; pointsAwarded: string }
type TierDraft = { code: string; nameAr: string; nameEn: string; minLifetimePoints: string; multiplier: string }
type MilestoneDraft = {
  requiredStreak: string
  badgeNameAr: string
  badgeNameEn: string
  pointMultiplier: string
  bonusPoints: string
  grantFreezeShield: boolean
}

type Draft = {
  programNameAr: string
  programNameEn: string
  currencyValuePerPoint: string
  minPointsToRedeem: string
  maxOrderDiscountPercentageFromPoints: string
  allowStackingWithCoupons: boolean
  inactivityExpiryDays: string
  enableSpendRatio: boolean
  pointsPerCurrencyBlock: string
  currencyBlockAmount: string
  enableOrderCount: boolean
  pointsPerOrder: string
  everyNthOrderMilestone: string
  everyNthOrderBonusPoints: string
  signupWelcomeBonusPoints: string
  referralFirstOrderBonusPoints: string
  enablePriceRanges: boolean
  priceRanges: PriceRangeDraft[]
  tiers: TierDraft[]
  streakEnabled: boolean
  streakWindowDays: string
  streakGraceHours: string
  milestones: MilestoneDraft[]
}

function draftFromConfig(config: LoyaltyConfig): Draft {
  const r = config.earningRules
  const text = (value: number | null) => (value === null ? '' : String(value))
  return {
    programNameAr: config.programNameAr,
    programNameEn: config.programNameEn,
    currencyValuePerPoint: String(config.currencyValuePerPoint),
    minPointsToRedeem: String(config.minPointsToRedeem),
    maxOrderDiscountPercentageFromPoints: String(config.maxOrderDiscountPercentageFromPoints),
    allowStackingWithCoupons: config.allowStackingWithCoupons,
    inactivityExpiryDays: text(config.inactivityExpiryDays),
    enableSpendRatio: r.enableSpendRatio,
    pointsPerCurrencyBlock: String(r.pointsPerCurrencyBlock),
    currencyBlockAmount: String(r.currencyBlockAmount),
    enableOrderCount: r.enableOrderCount,
    pointsPerOrder: String(r.pointsPerOrder),
    everyNthOrderMilestone: text(r.everyNthOrderMilestone),
    everyNthOrderBonusPoints: String(r.everyNthOrderBonusPoints),
    signupWelcomeBonusPoints: String(r.signupWelcomeBonusPoints),
    referralFirstOrderBonusPoints: String(r.referralFirstOrderBonusPoints),
    enablePriceRanges: r.enablePriceRanges,
    priceRanges: r.priceRanges.map((row) => ({
      minNetAmount: String(row.minNetAmount),
      maxNetAmount: row.maxNetAmount === null ? '' : String(row.maxNetAmount),
      pointsAwarded: String(row.pointsAwarded),
    })),
    tiers: config.tiers.map((tier) => ({
      code: tier.code,
      nameAr: tier.nameAr,
      nameEn: tier.nameEn,
      minLifetimePoints: String(tier.minLifetimePoints),
      multiplier: String(tier.multiplier),
    })),
    streakEnabled: config.streaks.isEnabled,
    streakWindowDays: String(config.streaks.windowDays),
    streakGraceHours: String(config.streaks.graceHours),
    milestones: config.streaks.milestones.map((milestone) => ({
      requiredStreak: String(milestone.requiredStreak),
      badgeNameAr: milestone.badgeNameAr,
      badgeNameEn: milestone.badgeNameEn ?? '',
      pointMultiplier: String(milestone.pointMultiplier),
      bonusPoints: String(milestone.bonusPoints),
      grantFreezeShield: milestone.grantFreezeShield,
    })),
  }
}

// Builds the request from the form
export function inputFromDraft(config: LoyaltyConfig, draft: Draft): SaveLoyaltyConfigInput {
  const base = configToInput(config)
  const milestone = optionalNumber(draft.everyNthOrderMilestone)
  const expiry = optionalNumber(draft.inactivityExpiryDays)
  return {
    ...base,
    programNameAr: draft.programNameAr.trim(),
    programNameEn: draft.programNameEn.trim(),
    currencyValuePerPoint: numberOr(draft.currencyValuePerPoint, 0),
    minPointsToRedeem: numberOr(draft.minPointsToRedeem, 0),
    maxOrderDiscountPercentageFromPoints: numberOr(draft.maxOrderDiscountPercentageFromPoints, 0),
    allowStackingWithCoupons: draft.allowStackingWithCoupons,
    inactivityExpiryDays: expiry === 'bad' ? -1 : expiry,
    earningRules: {
      ...base.earningRules,
      enableSpendRatio: draft.enableSpendRatio,
      pointsPerCurrencyBlock: numberOr(draft.pointsPerCurrencyBlock, 0),
      currencyBlockAmount: numberOr(draft.currencyBlockAmount, 0),
      enableOrderCount: draft.enableOrderCount,
      pointsPerOrder: numberOr(draft.pointsPerOrder, 0),
      everyNthOrderMilestone: milestone === 'bad' ? 0 : milestone,
      // The API rejects a bonus without a milestone.
      everyNthOrderBonusPoints: milestone === null ? 0 : numberOr(draft.everyNthOrderBonusPoints, 0),
      signupWelcomeBonusPoints: numberOr(draft.signupWelcomeBonusPoints, 0),
      referralFirstOrderBonusPoints: numberOr(draft.referralFirstOrderBonusPoints, 0),
      enablePriceRanges: draft.enablePriceRanges,
      priceRanges: draft.priceRanges.map((row) => ({
        minNetAmount: numberOrNaN(row.minNetAmount),
        maxNetAmount: row.maxNetAmount.trim() === '' ? null : numberOrNaN(row.maxNetAmount),
        pointsAwarded: numberOrNaN(row.pointsAwarded),
      })),
    },
    tiers: draft.tiers.map((tier) => ({
      code: tier.code.trim(),
      nameAr: tier.nameAr.trim(),
      nameEn: tier.nameEn.trim(),
      minLifetimePoints: numberOrNaN(tier.minLifetimePoints),
      multiplier: numberOrNaN(tier.multiplier),
    })),
    streaks: {
      isEnabled: draft.streakEnabled,
      windowDays: numberOrNaN(draft.streakWindowDays),
      graceHours: numberOrNaN(draft.streakGraceHours),
      milestones: draft.milestones.map((milestone) => ({
        requiredStreak: numberOrNaN(milestone.requiredStreak),
        badgeNameAr: milestone.badgeNameAr.trim(),
        // An empty English badge name is left out, the way the API returns it
        ...(milestone.badgeNameEn.trim() ? { badgeNameEn: milestone.badgeNameEn.trim() } : {}),
        pointMultiplier: numberOrNaN(milestone.pointMultiplier),
        bonusPoints: numberOrNaN(milestone.bonusPoints),
        grantFreezeShield: milestone.grantFreezeShield,
      })),
    },
  }
}

function ProgramTab({ lang, api, config, failure, onFailure, onSaved, onConflict }: {
  lang: Lang
  api: Api
  config: LoyaltyConfig
  failure: { card: CardKey; message: string } | null
  onFailure: (failure: { card: CardKey; message: string } | null) => void
  onSaved: (config: LoyaltyConfig) => void
  onConflict: (card: CardKey) => void
}) {
  const c = manageCopy[lang]
  const l = loyaltyCopy[lang]
  const [draft, setDraft] = useState<Draft>(() => draftFromConfig(config))
  const [issues, setIssues] = useState<LoyaltyIssue[]>([])
  const [saving, setSaving] = useState(false)
  const [sim, setSim] = useState({ subTotal: '200', discount: '0', orders: '1', multiplier: '1' })
  const patch = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }))

  const patchRange = (index: number, next: Partial<PriceRangeDraft>) =>
    setDraft((current) => ({ ...current, priceRanges: current.priceRanges.map((row, i) => (i === index ? { ...row, ...next } : row)) }))
  const addRange = () =>
    setDraft((current) => ({ ...current, priceRanges: [...current.priceRanges, { minNetAmount: '', maxNetAmount: '', pointsAwarded: '' }] }))
  const removeRange = (index: number) =>
    setDraft((current) => ({ ...current, priceRanges: current.priceRanges.filter((_, i) => i !== index) }))
  // Switching the rule on with no bracket to fill would only block the save
  const toggleRanges = () =>
    setDraft((current) => ({
      ...current,
      enablePriceRanges: !current.enablePriceRanges,
      priceRanges:
        !current.enablePriceRanges && current.priceRanges.length === 0
          ? [{ minNetAmount: '', maxNetAmount: '', pointsAwarded: '' }]
          : current.priceRanges,
    }))

  const patchTier = (index: number, next: Partial<TierDraft>) =>
    setDraft((current) => ({ ...current, tiers: current.tiers.map((tier, i) => (i === index ? { ...tier, ...next } : tier)) }))
  const addTier = () =>
    setDraft((current) => ({
      ...current,
      tiers: [
        ...current.tiers,
        // The first tier is the base one, and it starts at 0 lifetime points
        { code: '', nameAr: '', nameEn: '', minLifetimePoints: current.tiers.length === 0 ? '0' : '', multiplier: '1' },
      ],
    }))
  const removeTier = (index: number) =>
    setDraft((current) => ({ ...current, tiers: current.tiers.filter((_, i) => i !== index) }))

  const patchMilestone = (index: number, next: Partial<MilestoneDraft>) =>
    setDraft((current) => ({ ...current, milestones: current.milestones.map((milestone, i) => (i === index ? { ...milestone, ...next } : milestone)) }))
  const addMilestone = () =>
    setDraft((current) => ({
      ...current,
      milestones: [
        ...current.milestones,
        { requiredStreak: '', badgeNameAr: '', badgeNameEn: '', pointMultiplier: '1', bonusPoints: '0', grantFreezeShield: false },
      ],
    }))
  const removeMilestone = (index: number) =>
    setDraft((current) => ({ ...current, milestones: current.milestones.filter((_, i) => i !== index) }))

  const input = useMemo(() => inputFromDraft(config, draft), [config, draft])
  const result = useMemo(
    () =>
      simulateOrderLoyaltyPoints({
        isEnabled: true,
        orderSubTotal: numberOr(sim.subTotal, 0),
        productDiscountAmount: numberOr(sim.discount, 0),
        completedOrdersCount: Math.max(0, Math.floor(numberOr(sim.orders, 1))),
        activeMultiplier: numberOr(sim.multiplier, 1),
        earningRules: input.earningRules,
      }),
    [input, sim],
  )
  const egp = (result.totalPointsAwarded * input.currencyValuePerPoint).toFixed(2).replace(/\.00$/, '')
  // What the program pays back as a share of the food the customer paid for
  const margin = result.netFoodSubTotal > 0
    ? ((result.totalPointsAwarded * input.currencyValuePerPoint) / result.netFoodSubTotal) * 100
    : 0

  const inFlight = useRef(false)

  // What each card owns, compared field by field against what was loaded
  const baseline = useMemo(() => inputFromDraft(config, draftFromConfig(config)), [config])
  const same = (values: unknown[]) => JSON.stringify(values)
  const dirty: Record<CardKey, boolean> = {
    names: same([input.programNameAr, input.programNameEn]) !== same([baseline.programNameAr, baseline.programNameEn]),
    guardrails: same([input.currencyValuePerPoint, input.minPointsToRedeem, input.maxOrderDiscountPercentageFromPoints, input.inactivityExpiryDays, input.allowStackingWithCoupons])
      !== same([baseline.currencyValuePerPoint, baseline.minPointsToRedeem, baseline.maxOrderDiscountPercentageFromPoints, baseline.inactivityExpiryDays, baseline.allowStackingWithCoupons]),
    earning: same([input.earningRules.enableSpendRatio, input.earningRules.pointsPerCurrencyBlock, input.earningRules.currencyBlockAmount, input.earningRules.enableOrderCount, input.earningRules.pointsPerOrder, input.earningRules.everyNthOrderMilestone, input.earningRules.everyNthOrderBonusPoints, input.earningRules.signupWelcomeBonusPoints, input.earningRules.referralFirstOrderBonusPoints])
      !== same([baseline.earningRules.enableSpendRatio, baseline.earningRules.pointsPerCurrencyBlock, baseline.earningRules.currencyBlockAmount, baseline.earningRules.enableOrderCount, baseline.earningRules.pointsPerOrder, baseline.earningRules.everyNthOrderMilestone, baseline.earningRules.everyNthOrderBonusPoints, baseline.earningRules.signupWelcomeBonusPoints, baseline.earningRules.referralFirstOrderBonusPoints]),
    priceRanges: same([input.earningRules.enablePriceRanges, input.earningRules.priceRanges]) !== same([baseline.earningRules.enablePriceRanges, baseline.earningRules.priceRanges]),
    tiers: same([input.tiers]) !== same([baseline.tiers]),
    streaks: same([input.streaks]) !== same([baseline.streaks]),
  }
  const issuesOf = (card: CardKey) => issues.filter((key) => CARD_OF_ISSUE[key] === card)

  // The API takes the whole program in one PUT, so any card's button saves it
  // all: validation first, then a single request, then every button goes away
  const submit = async (card: CardKey) => {
    const found = validateLoyaltyConfig(input)
    setIssues(found)
    if (found.length > 0) {
      onFailure({ card, message: c.saveError })
      const first = found[0]
      const field = document.getElementById(FIRST_FIELD_OF_ISSUE[first])
      if (typeof field?.scrollIntoView === 'function') field.scrollIntoView({ block: 'center' })
      if (field instanceof HTMLElement) field.focus({ preventScroll: true })
      return
    }
    // A ref, not the state flag: two presses in the same tick must not both send
    if (inFlight.current) return
    inFlight.current = true
    setSaving(true)
    try {
      onSaved(await api.saveLoyaltyConfig(input))
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'conflict') onConflict(card)
      else onFailure({ card, message: c.saveError })
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  const issueFor = (...keys: LoyaltyIssue[]) => keys.filter((key) => issues.includes(key)).map((key) => l.issues[key])
  const card = 'rounded-2xl border border-line bg-white p-4 shadow-card'
  const row = 'flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2'

  // The problems of one card, and its own save, sit together at the card's end
  const CardFooter = ({ card: key }: { card: CardKey }) => {
    const mine = issuesOf(key)
    const failed = failure?.card === key ? failure.message : null
    if (!failed && mine.length === 0 && !dirty[key]) return null
    return (
      <div className="mt-3 grid gap-2">
        {(failed || mine.length > 0) && (
          <ul role="alert" className="grid gap-1 rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700">
            {failed && <li>{failed}</li>}
            {mine.map((issue) => <li key={issue}>{l.issues[issue]}</li>)}
          </ul>
        )}
        {dirty[key] && (
          <div className="flex justify-end">
            <button type="button" onClick={() => void submit(key)} disabled={saving} className={BTN_PRIMARY}>
              {saving && <SpinnerIcon className="h-4 w-4" />}
              {l.save}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
        <section className={card} aria-label={l.names}>
          <h2 className="mb-3 text-sm font-extrabold text-stone-800">{l.names}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="loy-name-ar" label={l.programNameAr}>
              <input id="loy-name-ar" type="text" maxLength={200} value={draft.programNameAr} onChange={(e) => patch({ programNameAr: e.target.value })} className={INPUT} />
            </Field>
            <Field id="loy-name-en" label={l.programNameEn}>
              <input id="loy-name-en" type="text" dir="ltr" maxLength={200} value={draft.programNameEn} onChange={(e) => patch({ programNameEn: e.target.value })} className={`${INPUT} text-start`} />
            </Field>
          </div>
          <CardFooter card="names" />
        </section>

        <section className={card} aria-label={l.guardrails}>
          <h2 className="mb-3 text-sm font-extrabold text-stone-800">{l.guardrails}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="loy-value" label={l.currencyValuePerPoint} hint={l.currencyValueHint}>
              <input id="loy-value" type="number" min="0" step="0.01" inputMode="decimal" value={draft.currencyValuePerPoint} onChange={(e) => patch({ currencyValuePerPoint: e.target.value })} className={INPUT} />
            </Field>
            <Field id="loy-min" label={l.minPointsToRedeem}>
              <input id="loy-min" type="number" min="1" step="1" inputMode="numeric" value={draft.minPointsToRedeem} onChange={(e) => patch({ minPointsToRedeem: e.target.value })} className={INPUT} />
            </Field>
            <Field id="loy-max" label={l.maxDiscountPercent} hint={l.maxDiscountHint}>
              <input id="loy-max" type="number" min="0" max="100" step="0.01" inputMode="decimal" value={draft.maxOrderDiscountPercentageFromPoints} onChange={(e) => patch({ maxOrderDiscountPercentageFromPoints: e.target.value })} className={INPUT} />
            </Field>
            <Field id="loy-expiry" label={l.inactivityDays}>
              <input id="loy-expiry" type="number" min="1" max="3650" step="1" inputMode="numeric" placeholder={l.neverExpire} value={draft.inactivityExpiryDays} onChange={(e) => patch({ inactivityExpiryDays: e.target.value })} className={INPUT} />
            </Field>
            <div className={`${row} sm:col-span-2`}>
              <span className="text-sm font-bold text-stone-800">{l.allowStacking}</span>
              <Switch checked={draft.allowStackingWithCoupons} label={l.allowStacking} onChange={() => patch({ allowStackingWithCoupons: !draft.allowStackingWithCoupons })} />
            </div>
          </div>
          <CardFooter card="guardrails" />
        </section>

        <section className={card} aria-label={l.earning}>
          <h2 className="mb-3 text-sm font-extrabold text-stone-800">{l.earning}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={`${row} sm:col-span-2`}>
              <span className="text-sm font-bold text-stone-800">{l.spendRatio}</span>
              <Switch checked={draft.enableSpendRatio} label={l.spendRatio} onChange={() => patch({ enableSpendRatio: !draft.enableSpendRatio })} />
            </div>
            {draft.enableSpendRatio && (
              <>
                <Field id="loy-ppb" label={l.pointsPerBlock}>
                  <input id="loy-ppb" type="number" min="1" step="1" inputMode="numeric" value={draft.pointsPerCurrencyBlock} onChange={(e) => patch({ pointsPerCurrencyBlock: e.target.value })} className={INPUT} />
                </Field>
                <Field id="loy-block" label={l.blockAmount}>
                  <input id="loy-block" type="number" min="0" step="0.01" inputMode="decimal" value={draft.currencyBlockAmount} onChange={(e) => patch({ currencyBlockAmount: e.target.value })} className={INPUT} />
                </Field>
              </>
            )}
            <div className={`${row} sm:col-span-2`}>
              <span className="text-sm font-bold text-stone-800">{l.orderCount}</span>
              <Switch checked={draft.enableOrderCount} label={l.orderCount} onChange={() => patch({ enableOrderCount: !draft.enableOrderCount })} />
            </div>
            {draft.enableOrderCount && (
              <>
                <Field id="loy-ppo" label={l.pointsPerOrder}>
                  <input id="loy-ppo" type="number" min="0" step="1" inputMode="numeric" value={draft.pointsPerOrder} onChange={(e) => patch({ pointsPerOrder: e.target.value })} className={INPUT} />
                </Field>
                <div />
                <Field id="loy-nth" label={l.nthMilestone}>
                  <input id="loy-nth" type="number" min="2" step="1" inputMode="numeric" placeholder={l.noLimit} value={draft.everyNthOrderMilestone} onChange={(e) => patch({ everyNthOrderMilestone: e.target.value })} className={INPUT} />
                </Field>
                <Field id="loy-nth-bonus" label={l.nthBonus}>
                  <input id="loy-nth-bonus" type="number" min="0" step="1" inputMode="numeric" disabled={draft.everyNthOrderMilestone.trim() === ''} value={draft.everyNthOrderMilestone.trim() === '' ? '0' : draft.everyNthOrderBonusPoints} onChange={(e) => patch({ everyNthOrderBonusPoints: e.target.value })} className={INPUT} />
                </Field>
              </>
            )}
            <Field id="loy-signup" label={l.signupBonus}>
              <input id="loy-signup" type="number" min="0" step="1" inputMode="numeric" value={draft.signupWelcomeBonusPoints} onChange={(e) => patch({ signupWelcomeBonusPoints: e.target.value })} className={INPUT} />
            </Field>
            <Field id="loy-referral" label={l.referralBonus}>
              <input id="loy-referral" type="number" min="0" step="1" inputMode="numeric" value={draft.referralFirstOrderBonusPoints} onChange={(e) => patch({ referralFirstOrderBonusPoints: e.target.value })} className={INPUT} />
            </Field>
          </div>
          {issueFor('spendRatio', 'orderCount').map((text) => <p key={text} className="mt-2 text-xs font-bold text-brand-700">{text}</p>)}
          <CardFooter card="earning" />
        </section>

        <section className={card} aria-label={l.priceRanges}>
          <div className={`${row} mb-3`}>
            <h2 className="text-sm font-extrabold text-stone-800">{l.priceRanges}</h2>
            <Switch checked={draft.enablePriceRanges} label={l.priceRangesEnabled} onChange={toggleRanges} />
          </div>
          {draft.enablePriceRanges && (
            <div className="grid gap-2">
              {draft.priceRanges.map((range, index) => (
                <div key={index} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field id={`pr-min-${index}`} label={l.priceRangeMin}>
                    <input
                      id={`pr-min-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={range.minNetAmount}
                      onChange={(event) => patchRange(index, { minNetAmount: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <Field id={`pr-max-${index}`} label={l.priceRangeMax}>
                    <input
                      id={`pr-max-${index}`}
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      placeholder={index === draft.priceRanges.length - 1 ? l.openEnded : l.noLimit}
                      value={range.maxNetAmount}
                      onChange={(event) => patchRange(index, { maxNetAmount: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <Field id={`pr-points-${index}`} label={l.priceRangePoints}>
                    <input
                      id={`pr-points-${index}`}
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={range.pointsAwarded}
                      onChange={(event) => patchRange(index, { pointsAwarded: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => removeRange(index)}
                    aria-label={l.remove}
                    className={`${btnDanger()} min-h-10 px-3`}
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <div>
                <button type="button" onClick={addRange} className={`${BTN_GHOST} min-h-9 px-3 text-xs`}>
                  <PlusIcon className="h-4 w-4" />
                  {l.addPriceRange}
                </button>
              </div>
            </div>
          )}
          <p className="mt-3 text-[11px] text-stone-500">{l.priceRangesHint}</p>
          <CardFooter card="priceRanges" />
        </section>

        <section className={card} aria-label={l.tiers}>
          <div className={`${row} mb-3`}>
            <h2 className="text-sm font-extrabold text-stone-800">{l.tiers}</h2>
            <button type="button" onClick={addTier} className={`${BTN_GHOST} min-h-9 px-3 text-xs`}>
              <PlusIcon className="h-4 w-4" />
              {l.addTier}
            </button>
          </div>
          {draft.tiers.length === 0 ? (
            <p className="text-xs text-stone-500">{l.tiersEmpty}</p>
          ) : (
            <div className="grid gap-2">
              {draft.tiers.map((tier, index) => (
                <div key={index} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field id={`tier-code-${index}`} label={l.tierCode}>
                    <input
                      id={`tier-code-${index}`}
                      type="text"
                      maxLength={40}
                      dir="ltr"
                      value={tier.code}
                      onChange={(event) => patchTier(index, { code: event.target.value })}
                      className={`${INPUT} text-start`}
                    />
                  </Field>
                  <Field id={`tier-name-ar-${index}`} label={l.tierNameAr}>
                    <input
                      id={`tier-name-ar-${index}`}
                      type="text"
                      maxLength={100}
                      value={tier.nameAr}
                      onChange={(event) => patchTier(index, { nameAr: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <Field id={`tier-name-en-${index}`} label={l.tierNameEn}>
                    <input
                      id={`tier-name-en-${index}`}
                      type="text"
                      maxLength={100}
                      dir="ltr"
                      value={tier.nameEn}
                      onChange={(event) => patchTier(index, { nameEn: event.target.value })}
                      className={`${INPUT} text-start`}
                    />
                  </Field>
                  <Field id={`tier-min-${index}`} label={l.tierMin}>
                    <input
                      id={`tier-min-${index}`}
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={tier.minLifetimePoints}
                      onChange={(event) => patchTier(index, { minLifetimePoints: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <Field id={`tier-mult-${index}`} label={l.tierMultiplier}>
                    <input
                      id={`tier-mult-${index}`}
                      type="number"
                      min="1"
                      step="0.05"
                      inputMode="decimal"
                      value={tier.multiplier}
                      onChange={(event) => patchTier(index, { multiplier: event.target.value })}
                      className={INPUT}
                    />
                  </Field>
                  <button
                    type="button"
                    onClick={() => removeTier(index)}
                    aria-label={l.remove}
                    className={`${btnDanger()} min-h-10 px-3`}
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-[11px] text-stone-500">{l.tiersHint}</p>
          <CardFooter card="tiers" />
        </section>

        <section className={card} aria-label={l.streaks}>
          <div className={`${row} mb-3`}>
            <h2 className="text-sm font-extrabold text-stone-800">{l.streaks}</h2>
            <Switch checked={draft.streakEnabled} label={l.streaksEnabled} onChange={() => patch({ streakEnabled: !draft.streakEnabled })} />
          </div>
          {draft.streakEnabled && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="streak-window" label={l.streakWindow}>
                <input
                  id="streak-window"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={draft.streakWindowDays}
                  onChange={(event) => patch({ streakWindowDays: event.target.value })}
                  className={INPUT}
                />
              </Field>
              <Field id="streak-grace" label={l.streakGrace}>
                <input
                  id="streak-grace"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={draft.streakGraceHours}
                  onChange={(event) => patch({ streakGraceHours: event.target.value })}
                  className={INPUT}
                />
              </Field>
            </div>
          )}
          <h3 className="mb-2 mt-4 text-xs font-extrabold text-ink-700">{l.milestones}</h3>
          <div className="grid gap-2">
            {draft.milestones.map((milestone, index) => (
              <div key={index} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field id={`ms-orders-${index}`} label={l.milestoneOrders}>
                  <input
                    id={`ms-orders-${index}`}
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={milestone.requiredStreak}
                    onChange={(event) => patchMilestone(index, { requiredStreak: event.target.value })}
                    className={INPUT}
                  />
                </Field>
                <Field id={`ms-badge-ar-${index}`} label={l.milestoneBadgeAr}>
                  <input
                    id={`ms-badge-ar-${index}`}
                    type="text"
                    maxLength={60}
                    value={milestone.badgeNameAr}
                    onChange={(event) => patchMilestone(index, { badgeNameAr: event.target.value })}
                    className={INPUT}
                  />
                </Field>
                <Field id={`ms-badge-en-${index}`} label={l.milestoneBadgeEn}>
                  <input
                    id={`ms-badge-en-${index}`}
                    type="text"
                    maxLength={60}
                    dir="ltr"
                    value={milestone.badgeNameEn}
                    onChange={(event) => patchMilestone(index, { badgeNameEn: event.target.value })}
                    className={`${INPUT} text-start`}
                  />
                </Field>
                <Field id={`ms-mult-${index}`} label={l.milestoneMultiplier}>
                  <input
                    id={`ms-mult-${index}`}
                    type="number"
                    min="1"
                    step="0.05"
                    inputMode="decimal"
                    value={milestone.pointMultiplier}
                    onChange={(event) => patchMilestone(index, { pointMultiplier: event.target.value })}
                    className={INPUT}
                  />
                </Field>
                <Field id={`ms-bonus-${index}`} label={l.milestoneBonus}>
                  <input
                    id={`ms-bonus-${index}`}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={milestone.bonusPoints}
                    onChange={(event) => patchMilestone(index, { bonusPoints: event.target.value })}
                    className={INPUT}
                  />
                </Field>
                <div className={row}>
                  <span className="text-xs font-bold text-ink-700">{l.milestoneShield}</span>
                  <Switch
                    checked={milestone.grantFreezeShield}
                    label={`${l.milestoneShield} ${index + 1}`}
                    onChange={() => patchMilestone(index, { grantFreezeShield: !milestone.grantFreezeShield })}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeMilestone(index)}
                  aria-label={l.remove}
                  className={`${btnDanger()} min-h-10 px-3`}
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div>
              <button type="button" onClick={addMilestone} className={`${BTN_GHOST} min-h-9 px-3 text-xs`}>
                <PlusIcon className="h-4 w-4" />
                {l.addMilestone}
              </button>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-stone-500">{l.streaksHint}</p>
          <CardFooter card="streaks" />
        </section>
      </form>

      <aside aria-label={l.simulator} className={`${card} h-fit self-start lg:sticky lg:top-4`}>
        <h2 className="mb-3 text-sm font-extrabold text-stone-800">{l.simulator}</h2>
        <div className="grid gap-3">
          <Field id="sim-sub" label={l.simSubtotal}>
            <input id="sim-sub" type="number" min="0" step="0.01" inputMode="decimal" value={sim.subTotal} onChange={(e) => setSim({ ...sim, subTotal: e.target.value })} className={INPUT} />
          </Field>
          <Field id="sim-disc" label={l.simDiscount}>
            <input id="sim-disc" type="number" min="0" step="0.01" inputMode="decimal" value={sim.discount} onChange={(e) => setSim({ ...sim, discount: e.target.value })} className={INPUT} />
          </Field>
          <Field id="sim-orders" label={l.simOrders}>
            <input id="sim-orders" type="number" min="1" step="1" inputMode="numeric" value={sim.orders} onChange={(e) => setSim({ ...sim, orders: e.target.value })} className={INPUT} />
          </Field>
          <Field id="sim-mult" label={l.simMultiplier} hint={l.tiersHint}>
            <input id="sim-mult" type="number" min="1" step="0.05" inputMode="decimal" value={sim.multiplier} onChange={(e) => setSim({ ...sim, multiplier: e.target.value })} className={INPUT} />
          </Field>
        </div>
        <dl className="mt-4 grid gap-2 rounded-xl bg-cream-50 p-3 text-sm">
          <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simNet}</dt><dd className="font-bold tabular-nums">{result.netFoodSubTotal}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simPoints}</dt><dd data-testid="sim-points" className="text-lg font-extrabold text-brand-700 tabular-nums">{result.totalPointsAwarded}</dd></div>
          <p className="text-xs text-stone-500">{l.simEgp(egp)}</p>
        </dl>
        <div className="mt-3 grid gap-1.5 rounded-xl border border-line p-3 text-xs" data-testid="sim-breakdown">
          <p className="font-extrabold text-ink-700">{l.simBreakdown}</p>
          <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simSpend}</dt><dd className="font-bold tabular-nums">{result.baseSpendPoints}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simOrderPoints}</dt><dd className="font-bold tabular-nums">{result.orderCountPoints}</dd></div>
          {result.nthMilestoneBonusPoints > 0 && (
            <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simNth}</dt><dd className="font-bold tabular-nums">{result.nthMilestoneBonusPoints}</dd></div>
          )}
          {result.priceRangePoints > 0 && (
            <div className="flex justify-between gap-2"><dt className="text-stone-500">{l.simBracket}</dt><dd className="font-bold tabular-nums">{result.priceRangePoints}</dd></div>
          )}
          <div className="flex justify-between gap-2 border-t border-line pt-1.5">
            <dt className="text-stone-500">{l.simMargin}</dt>
            <dd data-testid="sim-margin" className="font-extrabold tabular-nums">{margin.toFixed(2)}%</dd>
          </div>
        </div>
      </aside>
    </div>
  )
}

type RewardDraft = {
  titleAr: string
  titleEn: string
  descriptionAr: string
  descriptionEn: string
  rewardType: LoyaltyRewardType
  pointsCost: string
  menuItemId: string
  itemSizeId: string
  discountValue: string
  maxDiscountAmount: string
  minOrderSubTotal: string
  redemptionValidityDays: string
  maxRedemptionsPerCustomer: string
  sortOrder: string
  isActive: boolean
  imageKey: string | null
  file: File | null
}

function emptyRewardDraft(): RewardDraft {
  return {
    titleAr: '',
    titleEn: '',
    descriptionAr: '',
    descriptionEn: '',
    rewardType: 'FixedDiscountVoucher',
    pointsCost: '',
    menuItemId: '',
    itemSizeId: '',
    discountValue: '',
    maxDiscountAmount: '',
    minOrderSubTotal: '',
    redemptionValidityDays: '',
    maxRedemptionsPerCustomer: '',
    sortOrder: '0',
    isActive: true,
    imageKey: null,
    file: null,
  }
}

function draftFromReward(reward: LoyaltyReward): RewardDraft {
  const text = (value: number | null) => (value === null ? '' : String(value))
  return {
    titleAr: reward.titleAr,
    titleEn: reward.titleEn,
    descriptionAr: reward.descriptionAr ?? '',
    descriptionEn: reward.descriptionEn ?? '',
    rewardType: reward.rewardType,
    pointsCost: String(reward.pointsCost),
    menuItemId: reward.menuItemId ?? '',
    itemSizeId: reward.itemSizeId ?? '',
    discountValue: text(reward.discountValue),
    maxDiscountAmount: text(reward.maxDiscountAmount),
    minOrderSubTotal: text(reward.minOrderSubTotal),
    redemptionValidityDays: text(reward.redemptionValidityDays),
    maxRedemptionsPerCustomer: text(reward.maxRedemptionsPerCustomer),
    sortOrder: String(reward.sortOrder),
    isActive: reward.isActive,
    // The existing key goes back as is. imageUrl is never sent as a key.
    imageKey: reward.imageKey,
    file: null,
  }
}

function RewardsTab({ t, lang, api, uploadsEnabled, onToast }: {
  t: T
  lang: Lang
  api: Api
  uploadsEnabled: boolean
  onToast: (message: string, kind?: 'success' | 'error') => void
}) {
  const c = manageCopy[lang]
  const l = loyaltyCopy[lang]
  const [rewards, setRewards] = useState<LoyaltyReward[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<{ reward: LoyaltyReward | null } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [filter, setFilter] = useState<RewardsFilter>('all')
  const [counts, setCounts] = useState<{ all: number; active: number } | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  // The list the tab shows follows the filter; the pill counts come from one
  // unfiltered read, so a count never depends on what is currently on screen.
  useEffect(() => {
    let cancelled = false
    setState('loading')
    const active = filter === 'all' ? undefined : filter === 'active'
    api
      .listLoyaltyRewards(active)
      .then((list) => {
        if (cancelled) return
        setRewards(list)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (!cancelled) { setLoadFailure(caught); setState('error') }
      })
    return () => {
      cancelled = true
    }
  }, [api, filter, reloadKey])

  useEffect(() => {
    let cancelled = false
    api
      .listLoyaltyRewards()
      .then((list) => {
        if (!cancelled) setCounts({ all: list.length, active: list.filter((reward) => reward.isActive).length })
      })
      .catch(() => {
        if (!cancelled) setCounts(null)
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  const name = (reward: LoyaltyReward) => (lang === 'ar' ? reward.titleAr || reward.titleEn : reward.titleEn || reward.titleAr)

  const toggle = async (reward: LoyaltyReward) => {
    if (busyId) return
    setBusyId(reward.id)
    try {
      await api.setLoyaltyRewardStatus(reward.id, !reward.isActive)
      onToast(l.rewardToggled)
      reload()
    } catch {
      onToast(c.saveError, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (reward: LoyaltyReward) => {
    if (busyId) return
    if (confirmingId !== reward.id) {
      setConfirmingId(reward.id)
      return
    }
    setBusyId(reward.id)
    try {
      await api.deleteLoyaltyReward(reward.id)
      setConfirmingId(null)
      onToast(l.rewardDeleted)
      reload()
    } catch {
      onToast(c.saveError, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const summary = (reward: LoyaltyReward) => {
    if (reward.rewardType === 'PercentageDiscountVoucher') return `${reward.discountValue}%`
    if (reward.rewardType === 'FixedDiscountVoucher') return `${reward.discountValue} ${lang === 'ar' ? 'ج.م' : 'EGP'}`
    return l.rewardTypes[reward.rewardType]
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={l.tabRewards} className="flex gap-1 rounded-xl border border-line bg-white p-1 shadow-card">
          {REWARDS_FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-colors ${
                filter === key ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-500 hover:bg-cream-50 hover:text-ink-900'
              }`}
            >
              {l.rewardsFilters[key]}
              {counts ? ` (${key === 'all' ? counts.all : key === 'active' ? counts.active : counts.all - counts.active})` : ''}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setEditing({ reward: null })} className={BTN_PRIMARY}>
          <PlusIcon className="h-4 w-4" />
          {l.rewardsAdd}
        </button>
      </div>
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && rewards.length === 0 && <EmptyPanel text={l.rewardsEmpty} />}
      {state === 'ready' && rewards.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rewards.map((reward) => (
            <li key={reward.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card">
              {reward.imageUrl && <img src={reward.imageUrl} alt="" className="h-32 w-full object-cover" />}
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="break-words text-base font-extrabold text-stone-800">{name(reward)}</p>
                  <Pill tone={TONES[reward.rewardType]}>{l.rewardTypes[reward.rewardType]}</Pill>
                </div>
                <p className="mt-2 text-sm font-extrabold text-brand-600">{summary(reward)}</p>
                <p className="mt-1 text-xs font-bold text-stone-500 tabular-nums">{reward.pointsCost} {l.points}</p>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                  <Switch checked={reward.isActive} label={`${l.active}: ${name(reward)}`} disabled={busyId === reward.id} onChange={() => void toggle(reward)} />
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setEditing({ reward })} className={`${BTN_EDIT} min-h-10 px-3 text-xs`}>
                      <EditIcon className="h-4 w-4" />
                      {c.edit}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reward.id}
                      onClick={() => void remove(reward)}
                      aria-label={`${l.remove} ${name(reward)}`}
                      className={`${btnDanger(confirmingId === reward.id)} min-h-10 px-3 text-xs`}
                    >
                      {confirmingId === reward.id ? l.confirmDelete : c.delete}
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <RewardForm
          key={editing.reward?.id ?? 'new'}
          t={t}
          lang={lang}
          api={api}
          reward={editing.reward}
          uploadsEnabled={uploadsEnabled}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null)
            onToast(message)
            reload()
          }}
        />
      )}
    </div>
  )
}

function RewardForm({ t, lang, api, reward, uploadsEnabled, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  reward: LoyaltyReward | null
  uploadsEnabled: boolean
  onClose: () => void
  onDone: (message: string) => void
}) {
  const c = manageCopy[lang]
  const l = loyaltyCopy[lang]
  const [draft, setDraft] = useState<RewardDraft>(() => (reward ? draftFromReward(reward) : emptyRewardDraft()))
  const [items, setItems] = useState<MenuItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const patch = (next: Partial<RewardDraft>) => setDraft((current) => ({ ...current, ...next }))
  const type = draft.rewardType

  useEffect(() => {
    let cancelled = false
    api
      .listMenu()
      .then((menu) => {
        if (!cancelled) setItems(menu.flatMap((category) => category.items))
      })
      .catch(() => {
        // The picker stays empty; a free-item reward then cannot be saved.
      })
    return () => {
      cancelled = true
    }
  }, [api])

  const selectedItem = items.find((item) => item.id === draft.menuItemId)

  const onFile = (file: File | null) => {
    if (file && (!(LOYALTY_IMAGE_TYPES as readonly string[]).includes(file.type) || file.size > LOYALTY_IMAGE_MAX_BYTES || file.size < 1)) {
      setError(l.imageBad)
      return
    }
    setError(null)
    patch({ file })
  }

  const submit = async () => {
    setError(null)
    const discount = optionalNumber(draft.discountValue)
    const cap = optionalNumber(draft.maxDiscountAmount)
    const min = optionalNumber(draft.minOrderSubTotal)
    const validity = optionalNumber(draft.redemptionValidityDays)
    const perCustomer = optionalNumber(draft.maxRedemptionsPerCustomer)
    const cost = Number(draft.pointsCost)
    const sort = Number(draft.sortOrder || '0')
    if ([discount, cap, min, validity, perCustomer].includes('bad')) {
      setError(l.invalidReward)
      return
    }
    setSaving(true)
    try {
      let imageKey = draft.imageKey
      if (draft.file && uploadsEnabled) {
        try {
          const upload = await api.createLoyaltyImageUploadUrl({ fileName: draft.file.name, contentType: draft.file.type, sizeBytes: draft.file.size })
          // The signed URL carries its own authorisation: no Bearer header here.
          const put = await fetch(upload.uploadUrl, { method: 'PUT', body: draft.file, headers: { 'Content-Type': draft.file.type } })
          if (!put.ok) throw new Error('upload')
          imageKey = upload.objectKey
        } catch {
          setError(l.imageFailed)
          setSaving(false)
          return
        }
      }
      const input: SaveLoyaltyRewardInput = {
        titleAr: draft.titleAr.trim(),
        titleEn: draft.titleEn.trim(),
        descriptionAr: draft.descriptionAr.trim() || null,
        descriptionEn: draft.descriptionEn.trim() || null,
        imageKey,
        rewardType: type,
        pointsCost: cost,
        menuItemId: type === 'FreeMenuItem' ? draft.menuItemId || null : null,
        itemSizeId: type === 'FreeMenuItem' ? draft.itemSizeId || null : null,
        discountValue: type === 'FixedDiscountVoucher' || type === 'PercentageDiscountVoucher' ? (discount as number | null) : null,
        maxDiscountAmount: type === 'PercentageDiscountVoucher' ? (cap as number | null) : null,
        minOrderSubTotal: min as number | null,
        redemptionValidityDays: validity as number | null,
        maxRedemptionsPerCustomer: perCustomer as number | null,
        sortOrder: sort,
        isActive: draft.isActive,
      }
      if (reward) await api.updateLoyaltyReward(reward.id, input)
      else await api.createLoyaltyReward(input)
      onDone(c.saved)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'validation' ? l.invalidReward : c.saveError)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!reward) return
    setSaving(true)
    try {
      await api.deleteLoyaltyReward(reward.id)
      onDone(c.deleted)
    } catch {
      setError(c.saveError)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={reward ? l.rewardsEdit : l.rewardsAdd}
      closeLabel={t.actions.close}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {reward && (
              <button type="button" disabled={saving} onClick={() => (confirming ? void remove() : setConfirming(true))} className={btnDanger(confirming)}>
                {confirming ? l.confirmDelete : c.delete}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
            <button type="button" disabled={saving} onClick={() => void submit()} className={BTN_PRIMARY}>
              {saving && <SpinnerIcon className="h-4 w-4" />}
              {c.save}
            </button>
          </div>
        </div>
      }
    >
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700 sm:col-span-2">{error}</p>}
        <Field id="rw-type" label={l.rewardType}>
          <select id="rw-type" value={type} onChange={(e) => patch({ rewardType: e.target.value as LoyaltyRewardType })} className={INPUT}>
            {LOYALTY_REWARD_TYPES.map((value) => <option key={value} value={value}>{l.rewardTypes[value]}</option>)}
          </select>
        </Field>
        <Field id="rw-cost" label={l.pointsCost}>
          <input id="rw-cost" type="number" min="1" step="1" inputMode="numeric" value={draft.pointsCost} onChange={(e) => patch({ pointsCost: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-title-ar" label={l.titleAr}>
          <input id="rw-title-ar" type="text" maxLength={200} value={draft.titleAr} onChange={(e) => patch({ titleAr: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-title-en" label={l.titleEn}>
          <input id="rw-title-en" type="text" dir="ltr" maxLength={200} value={draft.titleEn} onChange={(e) => patch({ titleEn: e.target.value })} className={`${INPUT} text-start`} />
        </Field>
        <Field id="rw-desc-ar" label={l.descAr}>
          <input id="rw-desc-ar" type="text" maxLength={500} value={draft.descriptionAr} onChange={(e) => patch({ descriptionAr: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-desc-en" label={l.descEn}>
          <input id="rw-desc-en" type="text" dir="ltr" maxLength={500} value={draft.descriptionEn} onChange={(e) => patch({ descriptionEn: e.target.value })} className={`${INPUT} text-start`} />
        </Field>
        {type === 'FreeMenuItem' && (
          <>
            <Field id="rw-item" label={l.menuItem}>
              <select id="rw-item" value={draft.menuItemId} onChange={(e) => patch({ menuItemId: e.target.value, itemSizeId: '' })} className={INPUT}>
                <option value="">{l.menuItemPick}</option>
                {items.map((item) => <option key={item.id} value={item.id}>{lang === 'ar' ? item.nameAr : item.nameEn}</option>)}
              </select>
            </Field>
            {selectedItem?.sizes && selectedItem.sizes.length > 0 && (
              <Field id="rw-size" label={lang === 'ar' ? 'الحجم' : 'Size'}>
                <select id="rw-size" value={draft.itemSizeId} onChange={(e) => patch({ itemSizeId: e.target.value })} className={INPUT}>
                  <option value="" />
                  {selectedItem.sizes.map((size) => <option key={size.id} value={size.id}>{lang === 'ar' ? size.nameAr : size.nameEn}</option>)}
                </select>
              </Field>
            )}
          </>
        )}
        {(type === 'FixedDiscountVoucher' || type === 'PercentageDiscountVoucher') && (
          <Field id="rw-discount" label={type === 'PercentageDiscountVoucher' ? l.discountPercent : l.discountAmount}>
            <input id="rw-discount" type="number" min="0" step="0.01" inputMode="decimal" value={draft.discountValue} onChange={(e) => patch({ discountValue: e.target.value })} className={INPUT} />
          </Field>
        )}
        {type === 'PercentageDiscountVoucher' && (
          <Field id="rw-cap" label={l.maxDiscountAmount}>
            <input id="rw-cap" type="number" min="0" step="0.01" inputMode="decimal" placeholder={l.noLimit} value={draft.maxDiscountAmount} onChange={(e) => patch({ maxDiscountAmount: e.target.value })} className={INPUT} />
          </Field>
        )}
        <Field id="rw-min" label={l.minOrder}>
          <input id="rw-min" type="number" min="0" step="0.01" inputMode="decimal" placeholder={l.noLimit} value={draft.minOrderSubTotal} onChange={(e) => patch({ minOrderSubTotal: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-validity" label={l.validityDays}>
          <input id="rw-validity" type="number" min="1" max="3650" step="1" inputMode="numeric" placeholder={l.noLimit} value={draft.redemptionValidityDays} onChange={(e) => patch({ redemptionValidityDays: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-per" label={l.maxPerCustomer}>
          <input id="rw-per" type="number" min="1" step="1" inputMode="numeric" placeholder={l.noLimit} value={draft.maxRedemptionsPerCustomer} onChange={(e) => patch({ maxRedemptionsPerCustomer: e.target.value })} className={INPUT} />
        </Field>
        <Field id="rw-sort" label={l.sortOrder}>
          <input id="rw-sort" type="number" min="0" step="1" inputMode="numeric" value={draft.sortOrder} onChange={(e) => patch({ sortOrder: e.target.value })} className={INPUT} />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
          <span className="text-sm font-bold text-stone-800">{l.active}</span>
          <Switch checked={draft.isActive} label={l.active} onChange={() => patch({ isActive: !draft.isActive })} />
        </div>
        {uploadsEnabled && (
          <div className="sm:col-span-2">
            <Field id="rw-image" label={l.image} hint={reward?.imageKey && !draft.file ? `${l.imageHint} ${l.keepsImage}` : l.imageHint}>
              <input id="rw-image" type="file" accept={LOYALTY_IMAGE_TYPES.join(',')} onChange={(e) => onFile(e.target.files?.[0] ?? null)} className={`${INPUT} py-2`} />
            </Field>
          </div>
        )}
      </form>
    </Modal>
  )
}
