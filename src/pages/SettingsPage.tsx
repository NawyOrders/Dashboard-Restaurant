import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Api } from '../api'
import type { BranchDetails, DeliverySettings } from '../api/branches'
import type {
  RestaurantNotificationSettings,
  RestaurantPaymentSettings,
  RestaurantSettings,
  RestaurantWorkingHours,
} from '../api/types'
import { ChangePasswordError, changePasswordTwoStep } from '../changePassword'
import { getApiErrorMessage } from '../errorMessages'
import type { Lang, T } from '../i18n'
import { isStrongPassword } from '../setPassword'
import { PageHeading } from '../components/PageHeading'
import { PasswordInput } from '../components/PasswordInput'
import {
  buildBranchHoursFromSettings,
  extractSettingsHoursFromBranch,
  isBranchOpenNow,
  normalizeTimeInput,
} from '../notifications/branchHours'
import {
  BanknoteIcon,
  BellIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  LockIcon,
  ReceiptIcon,
  SpinnerIcon,
  StoreIcon,
  TruckIcon,
  VolumeIcon,
  WalletIcon,
} from '../icons'

export type SettingsPageProps = {
  t: T
  lang: string
  onToast: (message: string, kind?: 'success' | 'error') => void
  // Optional live branch binding so working-hour changes update branch status in real time.
  api?: Api | null
  branch?: BranchDetails | null
  isOpen?: boolean
  timeZoneId?: string | null
  canManageBranch?: boolean
  onBranchSaved?: (branch: BranchDetails) => void
  authSession?: {
    accessToken: string
    isMock?: boolean
  } | null
}

const INPUT =
  '!min-h-10 h-10 w-full rounded-xl border border-line bg-cream-50/40 px-3 text-[13.5px] text-ink-900 placeholder:text-ink-500/70 focus:border-brand-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200'

function branchName(branch: BranchDetails, lang: string): string {
  return (lang === 'ar' ? branch.nameAr : branch.nameEn) || branch.nameAr || branch.nameEn
}

// Time inputs accept 24h values only, so legacy or hand-entered values are
// normalized once, wherever the settings came from (defaults or the server).
function normalizeSettings(settings: RestaurantSettings): RestaurantSettings {
  return {
    ...settings,
    workingHours: {
      ...settings.workingHours,
      weekdaysFrom: normalizeTimeInput(settings.workingHours.weekdaysFrom, '11:00'),
      weekdaysTo: normalizeTimeInput(settings.workingHours.weekdaysTo, '03:00'),
      fridayFrom: normalizeTimeInput(settings.workingHours.fridayFrom, '13:00'),
      fridayTo: normalizeTimeInput(settings.workingHours.fridayTo, '04:00'),
    },
  }
}

export default function SettingsPage({
  t,
  lang,
  onToast,
  api = null,
  branch = null,
  isOpen,
  timeZoneId = null,
  canManageBranch = false,
  onBranchSaved,
  authSession = null,
}: SettingsPageProps) {
  const [settings, setSettings] = useState<RestaurantSettings>(() =>
    normalizeSettings(t.settingsPage.defaults),
  )
  const [savedSnapshot, setSavedSnapshot] = useState<RestaurantSettings>(settings)
  const [savingCard, setSavingCard] = useState<'branch' | 'hours' | 'kitchen' | 'payments' | null>(null)
  const [delivery, setDelivery] = useState<DeliverySettings | null>(null)
  const [deliveryLoaded, setDeliveryLoaded] = useState(!api)
  const [syncedBranchId, setSyncedBranchId] = useState<string | null>(null)

  // The fee fields live on the delivery-settings endpoint; the branch card reads
  // from the branch itself. Nothing here is stored on the device.
  //
  // No "already ran" guard: React's StrictMode mounts, unmounts and mounts again,
  // and a guard set before the request resolves would leave the second mount
  // waiting forever. Each mount runs its own request and only the live one is
  // allowed to write state.
  useEffect(() => {
    if (!api) {
      setDeliveryLoaded(true)
      return undefined
    }
    let cancelled = false
    const controller = new AbortController()
    api.getDeliverySettings(controller.signal)
      .then((loaded) => {
        if (cancelled) return
        setDelivery(loaded)
        setSettings((current) => ({ ...current, deliveryFee: loaded.baseDeliveryFee }))
        setSavedSnapshot((current) => ({ ...current, deliveryFee: loaded.baseDeliveryFee }))
        setDeliveryLoaded(true)
      })
      .catch(() => {
        if (cancelled) return
        // The request was aborted or failed: stop waiting so the page is usable.
        setDeliveryLoaded(true)
        onToast(t.settingsPage.loadError, 'error')
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [api, onToast, t.settingsPage.loadError])

  const loading = Boolean(api) && !deliveryLoaded

  const branchDirty =
    settings.restaurantName !== savedSnapshot.restaurantName ||
    settings.branchPhone !== savedSnapshot.branchPhone ||
    settings.address !== savedSnapshot.address ||
    settings.deliveryFee !== savedSnapshot.deliveryFee ||
    settings.minimumOrder !== savedSnapshot.minimumOrder ||
    settings.prepTimeMinutes !== savedSnapshot.prepTimeMinutes

  const hoursDirty =
    settings.workingHours.autoClose !== savedSnapshot.workingHours.autoClose ||
    settings.workingHours.weekdaysFrom !== savedSnapshot.workingHours.weekdaysFrom ||
    settings.workingHours.weekdaysTo !== savedSnapshot.workingHours.weekdaysTo ||
    settings.workingHours.fridayFrom !== savedSnapshot.workingHours.fridayFrom ||
    settings.workingHours.fridayTo !== savedSnapshot.workingHours.fridayTo

  useEffect(() => {
    if (!branch) return
    if (hoursDirty && syncedBranchId === branch.id) return
    const nextHours = extractSettingsHoursFromBranch(branch, t.settingsPage.defaults.workingHours)
    const seed = {
      restaurantName: branchName(branch, lang),
      branchPhone: branch.phone ?? '',
      address: branch.address ?? '',
      workingHours: { ...nextHours },
    }
    setSettings((current) => ({
      ...current,
      ...seed,
      workingHours: { ...current.workingHours, ...nextHours },
    }))
    setSavedSnapshot((current) => ({
      ...current,
      ...seed,
      workingHours: { ...current.workingHours, ...nextHours },
    }))
    setSyncedBranchId(branch.id)
  }, [branch, hoursDirty, syncedBranchId, t.settingsPage.defaults.workingHours, lang])

  const patch = (partial: Partial<RestaurantSettings>) => setSettings((current) => ({ ...current, ...partial }))
  const patchNotifications = (partial: Partial<RestaurantNotificationSettings>) =>
    setSettings((current) => ({ ...current, notifications: { ...current.notifications, ...partial } }))
  const patchPayments = (partial: Partial<RestaurantPaymentSettings>) =>
    setSettings((current) => ({ ...current, payments: { ...current.payments, ...partial } }))
  const patchHours = (partial: Partial<RestaurantWorkingHours>) =>
    setSettings((current) => ({ ...current, workingHours: { ...current.workingHours, ...partial } }))

  const handleSaveCard = async (card: 'branch' | 'hours') => {
    if (!api) {
      onToast(t.settingsPage.saveError, 'error')
      return
    }
    setSavingCard(card)
    try {
      if (card === 'branch') {
        if (!branch) throw new Error('no-branch')
        const patchBranch: Parameters<typeof api.updateBranch>[1] = {}
        if (settings.restaurantName.trim() !== branchName(branch, lang)) {
          // One name field on this screen, two on the branch: write the language
          // the owner is reading and leave the other one alone.
          if (lang === 'ar') patchBranch.nameAr = settings.restaurantName.trim()
          else patchBranch.nameEn = settings.restaurantName.trim()
        }
        if (settings.branchPhone.trim() !== (branch.phone ?? '')) patchBranch.phone = settings.branchPhone.trim()
        if (settings.address.trim() !== (branch.address ?? '')) patchBranch.address = settings.address.trim()
        const updated = Object.keys(patchBranch).length
          ? await api.updateBranch(branch.id, patchBranch)
          : branch
        onBranchSaved?.(updated)
        if (delivery && settings.deliveryFee !== delivery.baseDeliveryFee) {
          const saved = await api.updateDeliverySettings({ ...delivery, baseDeliveryFee: settings.deliveryFee })
          setDelivery(saved)
        }
        setSavedSnapshot((current) => ({
          ...current,
          restaurantName: settings.restaurantName,
          branchPhone: settings.branchPhone,
          address: settings.address,
          deliveryFee: settings.deliveryFee,
        }))
      } else {
        if (!branch || !canManageBranch) throw new Error('no-branch')
        const nextWorkingHours = buildBranchHoursFromSettings(settings.workingHours)
        const nowOpenWithNewHours = isBranchOpenNow(
          { ...branch, status: 'Open', workingHours: nextWorkingHours },
          timeZoneId,
        )
        const updated = await api.updateBranch(branch.id, {
          workingHours: nextWorkingHours,
          ...(nowOpenWithNewHours && branch.status === 'TemporarilyClosed' ? { status: 'Open' } : {}),
        })
        onBranchSaved?.(updated)
        setSavedSnapshot((current) => ({ ...current, workingHours: { ...settings.workingHours } }))
      }
      onToast(t.settingsPage.saved)
    } catch {
      onToast(t.settingsPage.saveError, 'error')
    } finally {
      setSavingCard(null)
    }
  }

  const s = t.settingsPage
  const liveOpen = branch ? isBranchOpenNow(branch, timeZoneId) : (isOpen ?? true)
  const currency = t.reports.currency
  const activePaymentCount = [settings.payments.cash, settings.payments.instapay, settings.payments.wallets].filter(Boolean).length

  const sectionLinks = [
    { id: 'settings-sec-branch', label: s.branch, icon: StoreIcon },
    { id: 'settings-sec-hours', label: s.hours, icon: ClockIcon },
    { id: 'settings-sec-kitchen', label: s.kitchen, icon: VolumeIcon },
    { id: 'settings-sec-payments', label: s.payments, icon: CreditCardIcon },
    { id: 'settings-sec-security', label: s.security, icon: LockIcon },
  ]

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeading title={s.title} subtitle={s.subtitle} />
        <div role="status" aria-live="polite" className="dashboard-panel p-6 text-sm font-semibold text-ink-500">
          {s.loading}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeading title={s.title} subtitle={s.subtitle} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <section className="dashboard-kpi-hero rounded-2xl border border-white/10 p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-white/75">{s.summary}</span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">
                <span className={`h-1.5 w-1.5 rounded-full ${liveOpen ? 'bg-mint-600' : 'bg-white/45'}`} aria-hidden="true" />
                {liveOpen ? s.openNow : t.nav.closed}
              </span>
            </div>
            <p className="mt-2 truncate text-base font-bold text-white">{settings.restaurantName || '—'}</p>
            <p className="mt-0.5 text-[11px] text-white/70">{s.summaryHint}</p>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/15 pt-3.5 text-center">
              <div className="rounded-xl bg-white/10 px-2 py-2">
                <p className="text-[10px] font-medium text-white/70">{s.deliveryFee}</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-white">
                  {settings.deliveryFee} {currency}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-2 py-2">
                <p className="text-[10px] font-medium text-white/70">{s.minimumOrder}</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-white">
                  {settings.minimumOrder} {currency}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 px-2 py-2">
                <p className="text-[10px] font-medium text-white/70">{s.prepTime}</p>
                <p className="mt-0.5 text-xs font-bold tabular-nums text-white">
                  {settings.prepTimeMinutes} {s.minutes}
                </p>
              </div>
            </div>
          </section>

          <nav aria-label={s.summary} className="dashboard-panel hidden p-2 lg:block">
            <ul className="flex flex-col gap-1">
              {sectionLinks.map(({ id, label, icon: Icon }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-ink-700 transition-colors hover:bg-cream-50 hover:text-brand-700"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-brand-600" />
                    <span className="truncate">{label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col gap-6">
          <SettingsCard
            id="settings-sec-branch"
            title={s.branch}
            icon={<StoreIcon className="h-[18px] w-[18px]" />}
            dirty={branchDirty}
            saving={savingCard === 'branch'}
            noChangesLabel={s.noChanges}
            saveLabel={s.save}
            onSave={() => void handleSaveCard('branch')}
            action={
              <span className="inline-flex items-center gap-1.5 rounded-md bg-mint-100 px-2.5 py-1 text-[11px] font-semibold text-[#176B4B]">
                <span className="h-1.5 w-1.5 rounded-full bg-mint-600" aria-hidden="true" />
                {s.activeBranch}
              </span>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field id="settings-name" label={s.restaurantName}>
                <input
                  id="settings-name"
                  type="text"
                  value={settings.restaurantName}
                  onChange={(event) => patch({ restaurantName: event.target.value })}
                  className={INPUT}
                />
              </Field>
              <Field id="settings-phone" label={s.branchPhone}>
                <input
                  id="settings-phone"
                  type="tel"
                  dir="ltr"
                  value={settings.branchPhone}
                  onChange={(event) => patch({ branchPhone: event.target.value })}
                  className={`${INPUT} text-start tabular-nums`}
                />
              </Field>
              <div className="md:col-span-2">
                <Field id="settings-address" label={s.address}>
                  <textarea
                    id="settings-address"
                    rows={2}
                    value={settings.address}
                    onChange={(event) => patch({ address: event.target.value })}
                    className={`${INPUT} !min-h-20 h-auto resize-y py-2.5`}
                  />
                </Field>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-line/70 bg-cream-50/60 p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="settings-delivery" label={s.deliveryFee}>
                  <div className="relative">
                    <input
                      id="settings-delivery"
                      type="number"
                      min={0}
                      step={1}
                      value={settings.deliveryFee}
                      onChange={(event) => patch({ deliveryFee: Number(event.target.value) || 0 })}
                      className={`${INPUT} bg-white pe-12 tabular-nums`}
                    />
                    <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-500">
                      {currency}
                    </span>
                  </div>
                </Field>
                <Field id="settings-minimum" label={s.minimumOrder}>
                  <div className="relative">
                    <input
                      id="settings-minimum"
                      type="number"
                      min={0}
                      step={1}
                      value={settings.minimumOrder}
                      disabled
                      onChange={(event) => patch({ minimumOrder: Number(event.target.value) || 0 })}
                      className={`${INPUT} bg-cream-50 pe-12 tabular-nums text-ink-500`}
                    />
                    <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-500">
                      {currency}
                    </span>
                  </div>
                </Field>
                <Field id="settings-prep" label={s.prepTime}>
                  <div className="relative">
                    <input
                      id="settings-prep"
                      type="number"
                      min={0}
                      step={1}
                      value={settings.prepTimeMinutes}
                      disabled
                      onChange={(event) => patch({ prepTimeMinutes: Number(event.target.value) || 0 })}
                      className={`${INPUT} bg-cream-50 pe-16 tabular-nums text-ink-500`}
                    />
                    <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-500">
                      {s.minutes}
                    </span>
                  </div>
                </Field>
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink-500">
                <span className="rounded-md border border-gold-200 bg-gold-50 px-2 py-0.5 text-gold-800">{s.unsupported}</span>
                {s.minimumOrder} · {s.prepTime} — {s.unsupportedHint}
              </p>
            </div>
          </SettingsCard>

          <SettingsCard
            id="settings-sec-hours"
            title={s.hours}
            subtitle={s.hoursSub}
            icon={<ClockIcon className="h-[18px] w-[18px]" />}
            dirty={hoursDirty}
            saving={savingCard === 'hours'}
            noChangesLabel={s.noChanges}
            saveLabel={s.save}
            onSave={() => void handleSaveCard('hours')}
          >
            <div className="rounded-xl border border-line/70 bg-cream-50/60 px-4">
              <ToggleRow
                title={s.autoClose}
                checked={settings.workingHours.autoClose}
                onChange={() => patchHours({ autoClose: !settings.workingHours.autoClose })}
              />
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-line/80 bg-cream-50/35 p-4">
                <p className="mb-3 text-xs font-bold text-ink-900">{s.weekdays}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field id="settings-weekdays-from" label={s.from}>
                    <input
                      id="settings-weekdays-from"
                      type="time"
                      dir="ltr"
                      value={settings.workingHours.weekdaysFrom}
                      onChange={(event) => patchHours({ weekdaysFrom: event.target.value })}
                      className={`${INPUT} bg-white tabular-nums`}
                    />
                  </Field>
                  <Field id="settings-weekdays-to" label={s.to}>
                    <input
                      id="settings-weekdays-to"
                      type="time"
                      dir="ltr"
                      value={settings.workingHours.weekdaysTo}
                      onChange={(event) => patchHours({ weekdaysTo: event.target.value })}
                      className={`${INPUT} bg-white tabular-nums`}
                    />
                  </Field>
                </div>
              </div>

              <div className="rounded-xl border border-line/80 bg-cream-50/35 p-4">
                <p className="mb-3 text-xs font-bold text-ink-900">{s.friday}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field id="settings-friday-from" label={s.from}>
                    <input
                      id="settings-friday-from"
                      type="time"
                      dir="ltr"
                      value={settings.workingHours.fridayFrom}
                      onChange={(event) => patchHours({ fridayFrom: event.target.value })}
                      className={`${INPUT} bg-white tabular-nums`}
                    />
                  </Field>
                  <Field id="settings-friday-to" label={s.to}>
                    <input
                      id="settings-friday-to"
                      type="time"
                      dir="ltr"
                      value={settings.workingHours.fridayTo}
                      onChange={(event) => patchHours({ fridayTo: event.target.value })}
                      className={`${INPUT} bg-white tabular-nums`}
                    />
                  </Field>
                </div>
              </div>
            </div>
          </SettingsCard>

          <SettingsCard
            id="settings-sec-kitchen"
            title={s.kitchen}
            subtitle={s.kitchenSub}
            icon={<VolumeIcon className="h-[18px] w-[18px]" />}
            action={<UnsupportedBadge label={s.unsupported} />}
          >
            <p className="mb-3 rounded-xl border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-semibold text-gold-800">
              {s.unsupportedHint}
            </p>
            <div className="divide-y divide-line/70">
              <ToggleRow
                title={s.repeatSound}
                hint={s.repeatSoundHint}
                leading={<BellIcon className="h-4 w-4" />}
                leadingClass="bg-brand-50 text-brand-600"
                checked={settings.notifications.repeatSound}
                disabled
                onChange={() => patchNotifications({ repeatSound: !settings.notifications.repeatSound })}
              />
              <ToggleRow
                title={s.autoPrint}
                hint={s.autoPrintHint}
                leading={<ReceiptIcon className="h-4 w-4" />}
                leadingClass="bg-gold-50 text-gold-800"
                checked={settings.notifications.autoPrint}
                disabled
                onChange={() => patchNotifications({ autoPrint: !settings.notifications.autoPrint })}
              />
              <ToggleRow
                title={s.notifyDispatch}
                hint={s.notifyDispatchHint}
                leading={<TruckIcon className="h-4 w-4" />}
                leadingClass="bg-mint-100 text-[#176B4B]"
                checked={settings.notifications.notifyOnDispatch}
                disabled
                onChange={() => patchNotifications({ notifyOnDispatch: !settings.notifications.notifyOnDispatch })}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            id="settings-sec-payments"
            title={s.payments}
            subtitle={s.paymentsSub}
            icon={<CreditCardIcon className="h-[18px] w-[18px]" />}
            action={
              <span className="rounded-md bg-cream-100 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-ink-700">
                {activePaymentCount} / 3 {s.enabled}
              </span>
            }
          >
            <p className="mb-3 rounded-xl border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-semibold text-gold-800">
              {s.paymentsOnPaymentsPage}
            </p>
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-line/80 bg-cream-50/35 px-4">
                <ToggleRow
                  title={s.cash}
                  leading={<BanknoteIcon className="h-4 w-4" />}
                  leadingClass="bg-gold-50 text-gold-800"
                  checked={settings.payments.cash}
                  disabled
                  onChange={() => patchPayments({ cash: !settings.payments.cash })}
                />
              </div>

              <div className="rounded-xl border border-line/80 bg-cream-50/35 px-4 pb-1">
                <ToggleRow
                  title={s.instapay}
                  leading={<CreditCardIcon className="h-4 w-4" />}
                  leadingClass="bg-[#F3E8FF] text-[#7B2CBF]"
                  checked={settings.payments.instapay}
                  disabled
                  onChange={() => patchPayments({ instapay: !settings.payments.instapay })}
                />
                {settings.payments.instapay && (
                  <div className="border-t border-line/60 pb-3 pt-3">
                    <Field id="settings-instapay" label={s.instapayHandle}>
                      <input
                        id="settings-instapay"
                        type="text"
                        dir="ltr"
                        value={settings.payments.instapayHandle}
                        disabled
                        onChange={(event) => patchPayments({ instapayHandle: event.target.value })}
                        className={`${INPUT} bg-white text-start`}
                      />
                    </Field>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-line/80 bg-cream-50/35 px-4 pb-1">
                <ToggleRow
                  title={s.wallets}
                  leading={<WalletIcon className="h-4 w-4" />}
                  leadingClass="bg-gold-50 text-gold-800"
                  checked={settings.payments.wallets}
                  disabled
                  onChange={() => patchPayments({ wallets: !settings.payments.wallets })}
                />
                {settings.payments.wallets && (
                  <div className="border-t border-line/60 pb-3 pt-3">
                    <Field id="settings-wallets" label={s.walletProviders}>
                      <input
                        id="settings-wallets"
                        type="text"
                        value={settings.payments.walletProviders}
                        disabled
                        onChange={(event) => patchPayments({ walletProviders: event.target.value })}
                        className={`${INPUT} bg-white`}
                      />
                    </Field>
                  </div>
                )}
              </div>
            </div>
          </SettingsCard>

          <PasswordSecurityCard
            t={t}
            s={s}
            lang={lang === 'ar' ? 'ar' : 'en'}
            authSession={authSession}
            onToast={onToast}
          />
        </div>
      </div>
    </div>
  )
}

function PasswordSecurityCard({
  t,
  s,
  lang,
  authSession,
  onToast,
}: {
  t: T
  s: T['settingsPage']
  lang: Lang
  authSession: SettingsPageProps['authSession']
  onToast: (message: string, kind?: 'success' | 'error') => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const weak = newPassword.length > 0 && !isStrongPassword(newPassword)
  const mismatch = confirmPassword.length > 0 && confirmPassword !== newPassword
  const sameAsCurrent = newPassword.length > 0 && newPassword === currentPassword

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError(null)

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError(s.passwordRequiredFields)
      return
    }
    if (!isStrongPassword(newPassword)) {
      setError(s.passwordRule)
      return
    }
    if (newPassword === currentPassword) {
      setError(s.passwordSameAsCurrent)
      return
    }
    if (newPassword !== confirmPassword) {
      setError(s.passwordMismatch)
      return
    }

    setSubmitting(true)
    try {
      if (authSession?.isMock) {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
        onToast(s.passwordUpdated)
        return
      }
      await changePasswordTwoStep(authSession?.accessToken ?? '', {
        currentPassword,
        newPassword,
        confirmPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      onToast(s.passwordUpdated)
    } catch (cause) {
      if (cause instanceof ChangePasswordError) {
        const mapped = getApiErrorMessage(cause.serverCode, lang)
        if (mapped) {
          setError(mapped)
        } else if (cause.code === 'differentFromCurrent') {
          setError(s.passwordSameAsCurrent)
        } else if (cause.code === 'mismatch') {
          setError(s.passwordMismatch)
        } else if (cause.code === 'rateLimited') {
          setError(getApiErrorMessage('RateLimit.Exceeded', lang) ?? s.passwordUpdateError)
        } else {
          setError(s.passwordUpdateError)
        }
      } else {
        setError(s.passwordUpdateError)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SettingsCard
      id="settings-sec-security"
      title={s.security}
      subtitle={s.securitySub}
      icon={<LockIcon className="h-[18px] w-[18px]" />}
    >
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {error && (
          <p role="alert" className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-bold text-error-700 md:col-span-2">
            {error}
          </p>
        )}
        <div className="md:col-span-2">
          <Field id="settings-current-password" label={s.currentPassword}>
            <PasswordInput
              id="settings-current-password"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
              disabled={submitting}
              dir={t.dir}
              showLabel={t.auth.show}
              hideLabel={t.auth.hide}
              className={`${INPUT} text-start`}
            />
          </Field>
        </div>
        <Field id="settings-new-password" label={s.newPassword}>
          <PasswordInput
            id="settings-new-password"
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            disabled={submitting}
            ariaInvalid={weak || sameAsCurrent}
            dir={t.dir}
            showLabel={t.auth.show}
            hideLabel={t.auth.hide}
            className={`${INPUT} text-start`}
          />
          <p className={`mt-1 text-[11px] font-medium ${weak ? 'text-brand-700' : 'text-ink-500'}`}>
            {sameAsCurrent ? s.passwordSameAsCurrent : s.passwordRule}
          </p>
        </Field>
        <Field id="settings-confirm-password" label={s.confirmPassword}>
          <PasswordInput
            id="settings-confirm-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            disabled={submitting}
            ariaInvalid={mismatch}
            dir={t.dir}
            showLabel={t.auth.show}
            hideLabel={t.auth.hide}
            className={`${INPUT} text-start`}
          />
          {mismatch && <p className="mt-1 text-[11px] font-bold text-brand-700">{s.passwordMismatch}</p>}
        </Field>
        <div className="flex justify-end border-t border-line/70 pt-4 md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          >
            {submitting ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <LockIcon className="h-4 w-4" />}
            {submitting ? s.updatingPassword : s.updatePassword}
          </button>
        </div>
      </form>
    </SettingsCard>
  )
}

function UnsupportedBadge({ label }: { label: string }) {
  return (
    <span className="rounded-md border border-gold-200 bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-gold-800">
      {label}
    </span>
  )
}

function SettingsCard({ id, title, subtitle, icon, action, dirty = false, saving = false, saveLabel, noChangesLabel, onSave, children }: {
  id?: string
  title: string
  subtitle?: string
  icon: ReactNode
  action?: ReactNode
  dirty?: boolean
  saving?: boolean
  saveLabel?: string
  noChangesLabel?: string
  onSave?: () => void
  children: ReactNode
}) {
  return (
    <section id={id} className="dashboard-panel scroll-mt-24 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-line/70 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-ink-900 sm:text-base">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs font-medium text-ink-500">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
      {onSave && saveLabel && (
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line/70 pt-4">
          <span className="text-xs font-semibold text-ink-500" aria-live="polite">
            {dirty ? '' : noChangesLabel}
          </span>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || saving}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-cream-200 disabled:text-ink-500 disabled:shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          >
            {saving ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <CheckIcon className="h-4 w-4" />}
            {saveLabel}
          </button>
        </div>
      )}
    </section>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-ink-700">{label}</label>
      {children}
    </div>
  )
}

function ToggleRow({ title, hint, leading, leadingClass, checked, disabled = false, onChange }: {
  title: string
  hint?: string
  leading?: ReactNode
  leadingClass?: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="flex min-w-0 items-start gap-3">
        {leading && (
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${leadingClass ?? 'bg-cream-100 text-ink-700'}`}>
            {leading}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[13.5px] font-bold text-ink-900">{title}</p>
          {hint && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{hint}</p>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={onChange}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 disabled:cursor-not-allowed ${
          disabled ? 'bg-stone-200 ring-1 ring-inset ring-stone-300' : checked ? 'bg-mint-600' : 'bg-stone-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all ${disabled ? 'bg-stone-400' : 'bg-white'} ${
            checked ? 'start-[22px]' : 'start-0.5'
          }`}
        />
      </button>
    </div>
  )
}
