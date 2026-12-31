import { useCallback, useEffect, useState } from 'react'
import type { Api } from '../api'
import type { BranchDetails, BranchStatus, BranchWorkingHour, DeliverySettings } from '../api/branches'
import { BRANCH_STATUSES, DAYS_OF_WEEK } from '../api/branches'
import { can, PERMISSIONS } from '../authz'
import { canOpenPage } from '../pageAccess'
import { useOptionalBranchScope } from '../branches/BranchScopeProvider'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { TimeWheelPicker } from '../components/TimeWheelPicker'
import { ClockIcon, EditIcon, MapPinIcon, PhoneIcon, PlusIcon, SpinnerIcon, StoreIcon, TruckIcon } from '../icons'
import { BTN_EDIT, BTN_GHOST, BTN_PRIMARY, btnWarning, EmptyPanel, ErrorPanel, Field, INPUT, LoadingPanel, Pill, Switch } from '../manage/kit'
import { manageCopy } from '../manage/text'
import { buildOpenBranchNowPatch, format12HourTime, isBranchOpenNow, localClock, resolveBranchTimeZone, toMinutes } from '../notifications/branchHours'
import { describeLoadError } from '../loadError'

export type BranchesPageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  timeZoneId?: string | null
  onChanged?: () => void
  onToast: (message: string, kind?: 'success' | 'error') => void
}

const BRANCH_INPUT = `${INPUT} !h-11 !text-[15px]`

const defaultHours = (): BranchWorkingHour[] =>
  DAYS_OF_WEEK.map((dayOfWeek) => ({ dayOfWeek, isClosed: false, openTime: '09:00', closeTime: '23:00', closesNextDay: false }))

type Draft = {
  nameAr: string
  nameEn: string
  address: string
  phone: string
  latitude: string
  longitude: string
  status: BranchStatus
  isActive: boolean
  isPrimary: boolean
  sortOrder: string
  workingHours: BranchWorkingHour[]
}

function draftOf(branch: BranchDetails | null): Draft {
  if (!branch) {
    return { nameAr: '', nameEn: '', address: '', phone: '', latitude: '', longitude: '', status: 'Open', isActive: true, isPrimary: false, sortOrder: '0', workingHours: defaultHours() }
  }
  const hours = DAYS_OF_WEEK.map((day) => branch.workingHours.find((hour) => hour.dayOfWeek === day) ?? { dayOfWeek: day, isClosed: true, openTime: null, closeTime: null, closesNextDay: false })
  return {
    nameAr: branch.nameAr,
    nameEn: branch.nameEn,
    address: branch.address,
    phone: branch.phone ?? '',
    latitude: branch.latitude == null ? '' : String(branch.latitude),
    longitude: branch.longitude == null ? '' : String(branch.longitude),
    status: branch.status,
    isActive: branch.isActive,
    isPrimary: branch.isPrimary,
    sortOrder: String(branch.sortOrder),
    workingHours: hours.map((hour) => ({ ...hour, openTime: hour.openTime?.slice(0, 5) ?? null, closeTime: hour.closeTime?.slice(0, 5) ?? null })),
  }
}

export default function BranchesPage({ t, lang, api, permissions, timeZoneId = null, onChanged, onToast }: BranchesPageProps) {
  const c = manageCopy[lang]
  const b = c.branches
  const branchScope = useOptionalBranchScope()
  const allowedBranchIds = branchScope?.allowedBranchIds ?? null
  const allowedKey = allowedBranchIds?.join(',') ?? '*'
  const canManage = can(permissions, PERMISSIONS.branchesManage)
  const canView = canOpenPage('branches', permissions)
  const [branches, setBranches] = useState<BranchDetails[]>([])
  const [delivery, setDelivery] = useState<DeliverySettings | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ branch: BranchDetails | null } | null>(null)

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const allowedSet = allowedBranchIds && allowedBranchIds.length > 0 ? new Set(allowedBranchIds) : null
    setState('loading')
    Promise.all([api.listBranches({ pageSize: 100 }), api.getDeliverySettings()])
      .then(([page, settings]) => {
        if (cancelled) return
        const filtered = allowedSet ? page.items.filter((item) => allowedSet.has(item.id)) : page.items
        setBranches([...filtered].sort((x, y) => x.sortOrder - y.sortOrder))
        setDelivery(settings)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (!cancelled) { setLoadFailure(caught); setState('error') }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, canView, reloadKey, allowedKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  const toggleBranchNow = async (branch: BranchDetails) => {
    setTogglingId(branch.id)
    const currentlyOpen = isBranchOpenNow(branch, timeZoneId)
    const patch = currentlyOpen
      ? { status: 'TemporarilyClosed' as const }
      : buildOpenBranchNowPatch(branch, timeZoneId)
    try {
      const updated = await api.updateBranch(branch.id, patch)
      setBranches((current) => current.map((item) => (item.id === updated.id ? updated : item)))
      onChanged?.()
      onToast(
        currentlyOpen
          ? t.actions.branchClosed
          : patch.workingHours
            ? t.actions.branchOpenedHours
            : t.actions.branchOpened,
      )
    } catch {
      onToast(t.actions.branchStatusError, 'error')
    } finally {
      setTogglingId(null)
    }
  }
  if (!canView) return <EmptyPanel text={c.noAccess} />
  const name = (branch: BranchDetails) => (lang === 'ar' ? branch.nameAr || branch.nameEn : branch.nameEn || branch.nameAr)
  const todayDayName = DAYS_OF_WEEK[localClock(new Date(), resolveBranchTimeZone(timeZoneId))?.dayIndex ?? new Date().getDay()]

  return (
    <div className="text-[15px] [&_label]:!text-sm [&_span.inline-flex]:!text-xs">
      <PageHeading
        title={b.title}
        subtitle={b.subtitle}
        action={
          canManage && (
            <button type="button" onClick={() => setEditing({ branch: null })} className={`${BTN_PRIMARY} min-h-11 text-sm`}>
              <PlusIcon className="h-4 w-4" />
              {b.add}
            </button>
          )
        }
      />
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
          <section className="min-w-0">
            {branches.length === 0 && <EmptyPanel text={b.empty} />}
            <ul className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {branches.map((branch) => {
                const liveOpen = isBranchOpenNow(branch, timeZoneId)
                const accentBar = !branch.isActive
                  ? 'bg-stone-300'
                  : liveOpen
                    ? 'bg-mint-600'
                    : branch.status === 'Open'
                      ? 'bg-gold-400'
                      : 'bg-stone-400'
                const iconTint = !branch.isActive
                  ? 'bg-stone-100 text-stone-500'
                  : liveOpen
                    ? 'bg-mint-100 text-[#176B4B]'
                    : branch.status === 'Open'
                      ? 'bg-gold-50 text-gold-800'
                      : 'bg-stone-100 text-stone-600'
                return (
                  <li
                    key={branch.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-shadow hover:shadow-soft"
                  >
                    <div className={`h-1.5 w-full ${accentBar}`} aria-hidden="true" />
                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-start gap-3">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTint}`} aria-hidden="true">
                          <StoreIcon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-base font-extrabold leading-6 text-ink-900">{name(branch)}</h3>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {branch.isPrimary && <Pill tone="muted">{b.primary}</Pill>}
                            {!branch.isActive && <Pill tone="muted">{b.inactive}</Pill>}
                            {/* One pill, one truth: the branch either takes orders now or
                                it does not. "Open" beside "Closed now (outside hours)"
                                said both at once, and the button below follows the live
                                state, so the badge has to as well. */}
                            {branch.isActive &&
                              (branch.status === 'TemporarilyClosed' ? (
                                <Pill tone="bad">{b.statuses.TemporarilyClosed}</Pill>
                              ) : liveOpen ? (
                                <Pill tone="good">{b.openNow}</Pill>
                              ) : (
                                <Pill tone="gold">{b.closedOutsideHours}</Pill>
                              ))}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl border border-line/70 bg-cream-50/70 px-3.5 py-2.5 text-[13px] text-ink-700">
                        <p className="flex items-start gap-2 leading-5">
                          <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                          <bdi className="min-w-0 break-words">{branch.address}</bdi>
                        </p>
                        {branch.phone && (
                          <p className="flex items-center gap-2 font-semibold tabular-nums">
                            <PhoneIcon className="h-4 w-4 shrink-0 text-brand-600" />
                            <bdi dir="ltr">{branch.phone}</bdi>
                          </p>
                        )}
                      </div>

                      <div className="mt-4">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink-500">
                          <ClockIcon className="h-3.5 w-3.5 text-brand-600" />
                          <span>{b.hours}</span>
                        </div>
                        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {branch.workingHours.map((hour) => {
                            const isToday = hour.dayOfWeek === todayDayName
                            return (
                              <li
                                key={hour.dayOfWeek}
                                className={`flex flex-col gap-0.5 rounded-xl border px-2.5 py-2 text-xs ${
                                  isToday
                                    ? 'border-line-strong bg-cream-200/70 text-ink-900'
                                    : 'border-line/70 bg-cream-50/40 text-ink-700'
                                }`}
                              >
                                {/* "Today" is a fact, not a fault: the accent is neutral
                                    because a red-branded tenant would otherwise paint it
                                    in the same red the product uses for errors. */}
                                <span className="flex items-center justify-between gap-2">
                                  <span className="font-bold">{b.days[hour.dayOfWeek]}</span>
                                  {isToday && (
                                    <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                      {b.today}
                                    </span>
                                  )}
                                </span>
                                {hour.isClosed ? (
                                  <span className="w-fit rounded-md bg-stone-100 px-1.5 py-0.5 text-[11px] font-bold text-stone-500">
                                    {b.closed}
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold tabular-nums">
                                    <bdi dir="ltr">{format12HourTime(hour.openTime, lang)}</bdi>
                                    <span aria-hidden="true">-</span>
                                    <bdi dir="ltr">{format12HourTime(hour.closeTime, lang)}</bdi>
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      </div>

                      {canManage && (
                        <div className="mt-auto pt-4">
                          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/70 pt-3.5">
                            {branch.isActive && (() => {
                              const isBusy = togglingId === branch.id
                              return (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void toggleBranchNow(branch)}
                                  className={`${liveOpen ? btnWarning(false) : BTN_PRIMARY} min-h-10 px-3.5 text-sm`}
                                >
                                  {isBusy && <SpinnerIcon className="h-4 w-4" />}
                                  {liveOpen ? b.closeBranchAction : b.openNowAction}
                                </button>
                              )
                            })()}
                            <button type="button" onClick={() => setEditing({ branch })} className={`${BTN_EDIT} min-h-10 px-3.5 text-sm`}>
                              <EditIcon className="h-4 w-4" />
                              {c.edit}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
          {delivery && <DeliveryCard lang={lang} api={api} settings={delivery} canManage={canManage} onSaved={(next) => { setDelivery(next); onToast(c.saved) }} onError={() => onToast(c.saveError)} />}
        </div>
      )}
      {editing && (
        <BranchForm
          key={editing.branch?.id ?? 'new'}
          t={t}
          lang={lang}
          api={api}
          branch={editing.branch}
          timeZoneId={timeZoneId}
          onClose={() => setEditing(null)}
          onDone={(saved) => {
            setEditing(null)
            setBranches((current) => {
              const exists = current.some((item) => item.id === saved.id)
              const next = exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]
              return next.sort((x, y) => x.sortOrder - y.sortOrder)
            })
            onToast(c.saved)
            reload()
            onChanged?.()
          }}
        />
      )}
    </div>
  )
}

function DeliveryCard({ lang, api, settings, canManage, onSaved, onError }: {
  lang: Lang
  api: Api
  settings: DeliverySettings
  canManage: boolean
  onSaved: (next: DeliverySettings) => void
  onError: () => void
}) {
  const b = manageCopy[lang].branches
  const [base, setBase] = useState(String(settings.baseDeliveryFee))
  const [perKm, setPerKm] = useState(String(settings.deliveryFeePerKm))
  const [radius, setRadius] = useState(settings.maxDeliveryRadiusKm == null ? '' : String(settings.maxDeliveryRadiusKm))
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    try {
      onSaved(await api.updateDeliverySettings({
        baseDeliveryFee: Number(base),
        deliveryFeePerKm: Number(perKm),
        maxDeliveryRadiusKm: radius.trim() === '' ? null : Number(radius),
      }))
    } catch {
      onError()
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card lg:sticky lg:top-20">
      <div className="h-1.5 w-full bg-brand-600" aria-hidden="true" />
      <div className="p-5">
        <div className="mb-4 flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><TruckIcon className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-ink-900">{b.delivery}</h2>
            <p className="mt-0.5 text-sm text-ink-500">{b.deliverySub}</p>
          </div>
        </div>
        <form className="grid gap-4 [&_label]:!text-sm [&_p]:!text-xs" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <Field id="delivery-base" label={b.baseFee}>
            <input id="delivery-base" type="number" min="0" step="0.01" dir="ltr" value={base} disabled={!canManage} onChange={(event) => setBase(event.target.value)} className={`${BRANCH_INPUT} text-start tabular-nums`} />
          </Field>
          <Field id="delivery-km" label={b.feePerKm}>
            <input id="delivery-km" type="number" min="0" step="0.01" dir="ltr" value={perKm} disabled={!canManage} onChange={(event) => setPerKm(event.target.value)} className={`${BRANCH_INPUT} text-start tabular-nums`} />
          </Field>
          <Field id="delivery-radius" label={b.maxRadius} hint={b.maxRadiusHint}>
            <input id="delivery-radius" type="number" min="0" step="0.1" dir="ltr" value={radius} disabled={!canManage} onChange={(event) => setRadius(event.target.value)} className={`${BRANCH_INPUT} text-start tabular-nums`} />
          </Field>
          {canManage && (
            <button type="submit" disabled={saving} className={`${BTN_PRIMARY} min-h-11 text-sm`}>
              {saving && <SpinnerIcon className="h-4 w-4" />}
              {b.saveDelivery}
            </button>
          )}
        </form>
      </div>
    </section>
  )
}

function normalizeWorkingHours(hours: BranchWorkingHour[]): BranchWorkingHour[] {
  return hours.map((hour) =>
    hour.isClosed
      ? { dayOfWeek: hour.dayOfWeek, isClosed: true, openTime: null, closeTime: null, closesNextDay: false }
      : hour,
  )
}

function BranchForm({ t, lang, api, branch, timeZoneId, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  branch: BranchDetails | null
  timeZoneId: string | null
  onClose: () => void
  onDone: (saved: BranchDetails) => void
}) {
  const c = manageCopy[lang]
  const b = c.branches
  const [draft, setDraft] = useState<Draft>(() => draftOf(branch))
  const [statusManuallyChanged, setStatusManuallyChanged] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const patch = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }))
  const patchHour = (index: number, next: Partial<BranchWorkingHour>) => {
    const updatedHours = draft.workingHours.map((hour, i) => {
      if (i !== index) return hour
      const merged = { ...hour, ...next }
      if (!merged.isClosed && (next.openTime !== undefined || next.closeTime !== undefined)) {
        const openMin = toMinutes(merged.openTime)
        const closeMin = toMinutes(merged.closeTime)
        if (openMin !== null && closeMin !== null) {
          merged.closesNextDay = closeMin <= openMin
        }
      }
      return merged
    })
    const nextPatch: Partial<Draft> = { workingHours: updatedHours }
    if (!statusManuallyChanged && draft.status === 'TemporarilyClosed') {
      const candidate: BranchDetails = {
        id: branch?.id ?? 'draft',
        nameAr: draft.nameAr,
        nameEn: draft.nameEn,
        address: draft.address,
        latitude: null,
        longitude: null,
        phone: null,
        status: 'Open',
        isActive: draft.isActive,
        isPrimary: draft.isPrimary,
        sortOrder: Number(draft.sortOrder) || 0,
        workingHours: normalizeWorkingHours(updatedHours),
      }
      if (isBranchOpenNow(candidate, timeZoneId)) {
        nextPatch.status = 'Open'
      }
    }
    patch(nextPatch)
  }

  const submit = async () => {
    setError(null)
    if (!draft.nameAr.trim() || !draft.nameEn.trim() || !draft.address.trim()) {
      setError(b.invalid)
      return
    }
    const workingHours = normalizeWorkingHours(draft.workingHours)
    const common = {
      nameAr: draft.nameAr.trim(),
      nameEn: draft.nameEn.trim(),
      address: draft.address.trim(),
      phone: draft.phone.trim() || null,
      latitude: draft.latitude.trim() === '' ? null : Number(draft.latitude),
      longitude: draft.longitude.trim() === '' ? null : Number(draft.longitude),
      status: draft.status,
      isActive: draft.isActive,
      isPrimary: draft.isPrimary,
      sortOrder: Number(draft.sortOrder),
      workingHours,
    }
    setSaving(true)
    try {
      const saved = branch ? await api.updateBranch(branch.id, common) : await api.createBranch(common)
      onDone(saved)
    } catch {
      setError(c.saveError)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={branch ? b.edit : b.add}
      closeLabel={t.actions.close}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
          <button type="button" disabled={saving} onClick={() => void submit()} className={BTN_PRIMARY}>
            {saving && <SpinnerIcon className="h-4 w-4" />}
            {c.save}
          </button>
        </div>
      }
    >
      <form className="grid gap-4 text-[15px] sm:grid-cols-2 [&_label]:!text-sm" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700 sm:col-span-2">{error}</p>}
        <Field id="branch-name-ar" label={b.nameAr}>
          <input id="branch-name-ar" type="text" maxLength={200} value={draft.nameAr} onChange={(event) => patch({ nameAr: event.target.value })} className={BRANCH_INPUT} />
        </Field>
        <Field id="branch-name-en" label={b.nameEn}>
          <input id="branch-name-en" type="text" maxLength={200} dir="ltr" value={draft.nameEn} onChange={(event) => patch({ nameEn: event.target.value })} className={`${BRANCH_INPUT} text-start`} />
        </Field>
        <div className="sm:col-span-2">
          <Field id="branch-address" label={b.address}>
            <input id="branch-address" type="text" dir="auto" value={draft.address} onChange={(event) => patch({ address: event.target.value })} className={BRANCH_INPUT} />
          </Field>
        </div>
        <Field id="branch-phone" label={b.phone}>
          <input id="branch-phone" type="tel" dir="ltr" value={draft.phone} onChange={(event) => patch({ phone: event.target.value })} className={`${BRANCH_INPUT} text-start`} />
        </Field>
        <Field id="branch-status" label={b.status} hint={draft.status === 'TemporarilyClosed' ? b.temporarilyClosedHint : undefined}>
          <select
            id="branch-status"
            value={draft.status}
            onChange={(event) => {
              setStatusManuallyChanged(true)
              patch({ status: event.target.value as BranchStatus })
            }}
            className={BRANCH_INPUT}
          >
            {BRANCH_STATUSES.map((value) => <option key={value} value={value}>{b.statuses[value]}</option>)}
          </select>
        </Field>
        <Field id="branch-lat" label={b.latitude}>
          <input id="branch-lat" type="number" step="any" dir="ltr" value={draft.latitude} onChange={(event) => patch({ latitude: event.target.value })} className={BRANCH_INPUT} />
        </Field>
        <Field id="branch-lon" label={b.longitude}>
          <input id="branch-lon" type="number" step="any" dir="ltr" value={draft.longitude} onChange={(event) => patch({ longitude: event.target.value })} className={BRANCH_INPUT} />
        </Field>
        <Field id="branch-sort" label={b.sortOrder}>
          <input id="branch-sort" type="number" min="0" step="1" value={draft.sortOrder} onChange={(event) => patch({ sortOrder: event.target.value })} className={BRANCH_INPUT} />
        </Field>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
            <span className="text-[15px] font-bold text-stone-800">{b.active}</span>
            <Switch checked={draft.isActive} label={b.active} onChange={() => patch({ isActive: !draft.isActive })} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
            <span className="text-[15px] font-bold text-stone-800">{b.makePrimary}</span>
            <Switch checked={draft.isPrimary} label={b.makePrimary} onChange={() => patch({ isPrimary: !draft.isPrimary })} />
          </div>
        </div>

        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-bold text-stone-700">{b.hours}</legend>
          <div className="hidden items-center gap-2 px-1 pb-1.5 text-xs font-extrabold text-ink-500 sm:grid sm:grid-cols-[110px_44px_1fr_1fr_auto]" aria-hidden="true">
            <span />
            <span />
            <span className="text-center">{b.from}</span>
            <span className="text-center">{b.to}</span>
            <span className="invisible flex items-center gap-1.5 text-xs font-bold">
              <span className="h-3.5 w-3.5" />
              {b.nextDay}
            </span>
          </div>
          <ul className="flex flex-col gap-2">
            {draft.workingHours.map((hour, index) => (
              <li key={hour.dayOfWeek} className="grid grid-cols-[96px_1fr] items-center gap-2 sm:grid-cols-[110px_auto_1fr_1fr_auto]">
                <span className="text-sm font-bold text-stone-700">{b.days[hour.dayOfWeek]}</span>
                <div className="flex items-center gap-2">
                  <Switch checked={!hour.isClosed} label={`${b.days[hour.dayOfWeek]}: ${b.closed}`} onChange={() => patchHour(index, hour.isClosed ? { isClosed: false, openTime: '09:00', closeTime: '23:00' } : { isClosed: true })} />
                  {hour.isClosed && <span className="text-sm font-bold text-stone-400">{b.closed}</span>}
                </div>
                {!hour.isClosed && (
                  <>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-bold text-ink-500 sm:hidden" aria-hidden="true">{b.from}</span>
                      <TimeWheelPicker
                        ariaLabel={`${b.days[hour.dayOfWeek]} ${b.opens}`}
                        lang={lang}
                        value={hour.openTime}
                        onChange={(value) => patchHour(index, { openTime: value })}
                        className={BRANCH_INPUT}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-bold text-ink-500 sm:hidden" aria-hidden="true">{b.to}</span>
                      <TimeWheelPicker
                        ariaLabel={`${b.days[hour.dayOfWeek]} ${b.closes}`}
                        lang={lang}
                        value={hour.closeTime}
                        onChange={(value) => patchHour(index, { closeTime: value })}
                        className={BRANCH_INPUT}
                      />
                    </div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
                      <input type="checkbox" checked={hour.closesNextDay} onChange={(event) => patchHour(index, { closesNextDay: event.target.checked })} />
                      {b.nextDay}
                    </label>
                  </>
                )}
              </li>
            ))}
          </ul>
        </fieldset>
      </form>
    </Modal>
  )
        }
