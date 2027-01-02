import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Api } from '../api'
import { ApiError } from '../api/types'
import type { MenuItem } from '../api/types'
import type { CreateDailyOfferInput, DailyDiscountType, DailyOffer, DailyOfferItemInput } from '../api/dailyOffers'
import { DAILY_DISCOUNT_TYPES } from '../api/dailyOffers'
import { can, PERMISSIONS } from '../authz'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { PlusIcon, SpinnerIcon } from '../icons'
import { BTN_EDIT, BTN_GHOST, BTN_POSITIVE, BTN_PRIMARY, btnDanger, EmptyPanel, ErrorPanel, Field, fromLocalInput, INPUT, LoadingPanel, Pill, Switch, toLocalInput } from '../manage/kit'
import { dailyOffersCopy } from '../manage/dailyOffersText'
import { manageCopy } from '../manage/text'
import { describeLoadError } from '../loadError'
import { offerItemId } from './OffersPage'

export type DailyOffersPageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  onToast: (message: string, kind?: 'success' | 'error') => void
  // Rendered inside the merged offers page, which owns the page heading
  embedded?: boolean
}

const TONES = { Disabled: 'muted', Scheduled: 'gold', ActiveNow: 'good', OutsideDailyWindow: 'gold', Expired: 'bad' } as const

type Row = { value: string; overridePrice: string }
type Choice = { value: string; menuItemId: string; sizeId: string | null; label: { ar: string; en: string } }

const choiceValue = (id: string, sizeId?: string | null) => (sizeId ? `${id}|${sizeId}` : id)

function menuChoices(menuItems: MenuItem[]): Choice[] {
  return menuItems.flatMap((item): Choice[] => {
    if (item.sizes && item.sizes.length > 0) {
      return item.sizes.map((size) => ({
        value: choiceValue(item.id, size.id),
        menuItemId: item.id,
        sizeId: size.id,
        label: { ar: `${item.nameAr} - ${size.nameAr}`, en: `${item.nameEn} - ${size.nameEn}` },
      }))
    }
    return [{ value: choiceValue(item.id), menuItemId: item.id, sizeId: null, label: { ar: item.nameAr, en: item.nameEn } }]
  })
}

export function rowsToItems(rows: Row[], choices: Choice[]): DailyOfferItemInput[] {
  return rows.flatMap((row) => {
    const choice = choices.find((entry) => entry.value === row.value)
    if (!choice) return []
    const price = row.overridePrice.trim() === '' ? null : Number(row.overridePrice)
    return [{ menuItemId: offerItemId(choice.menuItemId), ...(choice.sizeId ? { itemSizeId: choice.sizeId } : {}), overridePrice: price }]
  })
}

function ItemRows({ rows, setRows, choices, lang, showPrice, labels }: {
  rows: Row[]
  setRows: (rows: Row[]) => void
  choices: Choice[]
  lang: Lang
  showPrice: boolean
  labels: { addItem: string; removeItem: string; overridePrice: string }
}) {
  const patch = (index: number, next: Partial<Row>) => setRows(rows.map((row, i) => (i === index ? { ...row, ...next } : row)))
  return (
    <div className="grid gap-2 sm:col-span-2">
      {rows.map((row, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <select aria-label={`${index + 1}`} value={row.value} onChange={(event) => patch(index, { value: event.target.value })} className={`${INPUT} min-w-0 flex-1`}>
            {choices.map((choice) => <option key={choice.value} value={choice.value}>{lang === 'ar' ? choice.label.ar : choice.label.en}</option>)}
          </select>
          {showPrice && (
            <input aria-label={labels.overridePrice} placeholder={labels.overridePrice} type="number" min="0" step="0.01" inputMode="decimal" value={row.overridePrice} onChange={(event) => patch(index, { overridePrice: event.target.value })} className={`${INPUT} w-32`} />
          )}
          <button type="button" disabled={rows.length <= 1} onClick={() => setRows(rows.filter((_, i) => i !== index))} className={`${btnDanger(false)} min-h-10 px-3 text-xs`}>{labels.removeItem}</button>
        </div>
      ))}
      <div>
        <button type="button" disabled={choices.length === 0} onClick={() => setRows([...rows, { value: choices[0]?.value ?? '', overridePrice: '' }])} className={`${BTN_POSITIVE} min-h-10 px-3 text-xs`}>
          <PlusIcon className="h-4 w-4" />
          {labels.addItem}
        </button>
      </div>
    </div>
  )
}

export default function DailyOffersPage({ t, lang, api, permissions, onToast , embedded = false }: DailyOffersPageProps) {
  const c = manageCopy[lang]
  const d = dailyOffersCopy[lang]
  const canManage = can(permissions, PERMISSIONS.offersManage)
  const [offers, setOffers] = useState<DailyOffer[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<DailyOffer | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // The list comes from the backend, so a reload shows what is really configured
  useEffect(() => {
    if (!canManage) return
    let cancelled = false
    setState('loading')
    Promise.all([api.listDailyOffers(), api.listMenu()])
      .then(([list, menu]) => {
        if (cancelled) return
        setOffers(list)
        setMenuItems(menu.flatMap((category) => category.items))
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (!cancelled) { setLoadFailure(caught); setState('error') }
      })
    return () => {
      cancelled = true
    }
  }, [api, canManage, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  const choices = useMemo(() => menuChoices(menuItems), [menuItems])
  const name = (en: string, ar: string) => (lang === 'ar' ? ar || en : en || ar)
  const replace = (next: DailyOffer) => setOffers((current) => current.map((offer) => (offer.id === next.id ? next : offer)))

  const toggle = async (offer: DailyOffer) => {
    if (busyId) return
    setBusyId(offer.id)
    try {
      replace(await api.setDailyOfferEnabled(offer.id, !offer.isEnabled))
      onToast(d.toggled)
    } catch {
      onToast(c.saveError, 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (!canManage) return <EmptyPanel text={c.noAccess} />

  return (
    <div>
      {/* Inside the merged offers page the page heading belongs to the shell. */}
      {embedded ? (
        <div className="mb-4 flex justify-end">
          <button type="button" disabled={state !== 'ready' || choices.length === 0} onClick={() => setCreating(true)} className={BTN_PRIMARY}>
            <PlusIcon className="h-4 w-4" />
            {d.add}
          </button>
        </div>
      ) : (
        <PageHeading
          title={d.title}
          subtitle={d.subtitle}
          action={
            <button type="button" disabled={state !== 'ready' || choices.length === 0} onClick={() => setCreating(true)} className={BTN_PRIMARY}>
              <PlusIcon className="h-4 w-4" />
              {d.add}
            </button>
          }
        />
      )}
      <p className="mb-4 text-xs font-semibold text-stone-500">{d.sessionNote}</p>
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && offers.length === 0 && <EmptyPanel text={d.empty} />}
      {offers.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {offers.map((offer) => (
            <li key={offer.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <h3 className="break-words text-sm font-extrabold leading-6 text-stone-800">{name(offer.titleEn, offer.titleAr)}</h3>
                <Pill tone={TONES[offer.status]}>{d.statuses[offer.status]}</Pill>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                {d.window(offer.dailyStartTime.slice(0, 5), offer.dailyEndTime.slice(0, 5))}
                {offer.isOvernightWindow ? ` • ${d.overnight}` : ''}
              </p>
              <p className="mt-1 text-xs font-bold text-mint-600">
                {offer.discountType === 'Percentage' ? `-${offer.discountValue ?? 0}%` : d.discountTypes.FixedOverridePrice}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {offer.items.map((item) => name(item.menuItemNameEn, item.menuItemNameAr) || choices.find((choice) => offerItemId(choice.menuItemId) === item.menuItemId && (choice.sizeId ?? null) === item.itemSizeId)?.label[lang] || '—').join('، ')}
              </p>
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                <Switch checked={offer.isEnabled} label={`${d.enabled}: ${name(offer.titleEn, offer.titleAr)}`} disabled={busyId === offer.id} onChange={() => void toggle(offer)} />
                <button type="button" onClick={() => setEditing(offer)} className={`${BTN_EDIT} min-h-10 px-3 text-xs`}>{d.editItems}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {creating && (
        <CreateModal
          t={t}
          lang={lang}
          api={api}
          choices={choices}
          onClose={() => setCreating(false)}
          onDone={(offer) => {
            setOffers((current) => [offer, ...current])
            setCreating(false)
            onToast(d.created)
          }}
        />
      )}
      {editing && (
        <ItemsModal
          t={t}
          lang={lang}
          api={api}
          offer={editing}
          choices={choices}
          onClose={() => setEditing(null)}
          onDone={(offer) => {
            replace(offer)
            setEditing(null)
            onToast(d.itemsSaved)
          }}
        />
      )}
    </div>
  )
}

function CreateModal({ t, lang, api, choices, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  choices: Choice[]
  onClose: () => void
  onDone: (offer: DailyOffer) => void
}) {
  const c = manageCopy[lang]
  const d = dailyOffersCopy[lang]
  const start = new Date()
  const end = new Date(start.getTime() + 30 * 86_400_000)
  const [form, setForm] = useState({
    titleAr: '',
    titleEn: '',
    descriptionAr: '',
    descriptionEn: '',
    dailyStartTime: '16:00',
    dailyEndTime: '18:00',
    startsAt: toLocalInput(start.toISOString()),
    endsAt: toLocalInput(end.toISOString()),
    discountType: 'Percentage' as DailyDiscountType,
    discountValue: '20',
    isEnabled: true,
    notifyCustomers: false,
  })
  const [rows, setRows] = useState<Row[]>([{ value: choices[0]?.value ?? '', overridePrice: '' }])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const patch = (next: Partial<typeof form>) => setForm((current) => ({ ...current, ...next }))

  const submit = async () => {
    if (saving) return
    const input: CreateDailyOfferInput = {
      titleAr: form.titleAr.trim(),
      titleEn: form.titleEn.trim(),
      descriptionAr: form.descriptionAr.trim() || null,
      descriptionEn: form.descriptionEn.trim() || null,
      dailyStartTime: form.dailyStartTime,
      dailyEndTime: form.dailyEndTime,
      startsAtUtc: fromLocalInput(form.startsAt),
      endsAtUtc: fromLocalInput(form.endsAt),
      discountType: form.discountType,
      discountValue: form.discountType === 'Percentage' ? Number(form.discountValue) : null,
      items: rowsToItems(rows, choices),
      isEnabled: form.isEnabled,
      notifyCustomers: form.notifyCustomers,
    }
    setSaving(true)
    setError(null)
    try {
      onDone(await api.createDailyOffer(input))
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'forbidden') setError(c.noAccess)
      else if (cause instanceof ApiError && cause.code === 'validation') setError(d.invalid)
      else setError(c.saveError)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={d.add}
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
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700 sm:col-span-2">{error}</p>}
        <Field id="daily-title-ar" label={d.titleAr}>
          <input id="daily-title-ar" type="text" maxLength={200} value={form.titleAr} onChange={(event) => patch({ titleAr: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-title-en" label={d.titleEn}>
          <input id="daily-title-en" type="text" maxLength={200} dir="ltr" value={form.titleEn} onChange={(event) => patch({ titleEn: event.target.value })} className={`${INPUT} text-start`} />
        </Field>
        <Field id="daily-desc-ar" label={d.descriptionAr}>
          <input id="daily-desc-ar" type="text" value={form.descriptionAr} onChange={(event) => patch({ descriptionAr: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-desc-en" label={d.descriptionEn}>
          <input id="daily-desc-en" type="text" dir="ltr" value={form.descriptionEn} onChange={(event) => patch({ descriptionEn: event.target.value })} className={`${INPUT} text-start`} />
        </Field>
        <Field id="daily-from" label={d.dailyStart}>
          <input id="daily-from" type="time" value={form.dailyStartTime} onChange={(event) => patch({ dailyStartTime: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-to" label={d.dailyEnd}>
          <input id="daily-to" type="time" value={form.dailyEndTime} onChange={(event) => patch({ dailyEndTime: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-starts" label={d.starts}>
          <input id="daily-starts" type="datetime-local" value={form.startsAt} onChange={(event) => patch({ startsAt: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-ends" label={d.ends}>
          <input id="daily-ends" type="datetime-local" value={form.endsAt} onChange={(event) => patch({ endsAt: event.target.value })} className={INPUT} />
        </Field>
        <Field id="daily-type" label={d.discountType}>
          <select id="daily-type" value={form.discountType} onChange={(event) => patch({ discountType: event.target.value as DailyDiscountType })} className={INPUT}>
            {DAILY_DISCOUNT_TYPES.map((value) => <option key={value} value={value}>{d.discountTypes[value]}</option>)}
          </select>
        </Field>
        {form.discountType === 'Percentage' && (
          <Field id="daily-value" label={d.discountValue} hint={d.percentHint}>
            <input id="daily-value" type="number" min="1" max="99" step="0.5" inputMode="decimal" value={form.discountValue} onChange={(event) => patch({ discountValue: event.target.value })} className={INPUT} />
          </Field>
        )}
        <p className="text-xs font-bold text-stone-600 sm:col-span-2">{d.items}</p>
        <ItemRows rows={rows} setRows={setRows} choices={choices} lang={lang} showPrice labels={d} />
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <span className="text-sm font-bold text-stone-700">{d.enabled}</span>
          <Switch checked={form.isEnabled} label={d.enabled} onChange={() => patch({ isEnabled: !form.isEnabled })} />
        </div>
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <span className="text-sm font-bold text-stone-700">{d.notifyCustomers}</span>
          <Switch checked={form.notifyCustomers} label={d.notifyCustomers} onChange={() => patch({ notifyCustomers: !form.notifyCustomers })} />
        </div>
      </form>
    </Modal>
  )
}

function ItemsModal({ t, lang, api, offer, choices, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  offer: DailyOffer
  choices: Choice[]
  onClose: () => void
  onDone: (offer: DailyOffer) => void
}) {
  const c = manageCopy[lang]
  const d = dailyOffersCopy[lang]
  const initial = offer.items.flatMap((item): Row[] => {
    const choice = choices.find((entry) => offerItemId(entry.menuItemId) === item.menuItemId && (entry.sizeId ?? null) === item.itemSizeId)
    return choice ? [{ value: choice.value, overridePrice: item.overridePrice == null ? '' : String(item.overridePrice) }] : []
  })
  const [rows, setRows] = useState<Row[]>(initial.length > 0 ? initial : [{ value: choices[0]?.value ?? '', overridePrice: '' }])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      onDone(await api.setDailyOfferItems(offer.id, rowsToItems(rows, choices)))
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'validation' ? d.invalid : c.saveError)
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={d.editItems}
      closeLabel={t.actions.close}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
          <button type="button" disabled={saving} onClick={() => void submit()} className={BTN_PRIMARY}>
            {saving && <SpinnerIcon className="h-4 w-4" />}
            {d.saveItems}
          </button>
        </div>
      }
    >
      <div className="grid gap-4">
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700">{error}</p>}
        <ItemRows rows={rows} setRows={setRows} choices={choices} lang={lang} showPrice={offer.discountType === 'FixedOverridePrice'} labels={d} />
      </div>
    </Modal>
  )
}
