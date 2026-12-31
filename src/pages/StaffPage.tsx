import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Api } from '../api'
import { ApiError } from '../api/types'
import type { BranchDetails } from '../api/branches'
import type { RoleSummary } from '../api/roles'
import type { InvitationStatus, StaffInvitation, StaffStatus, StaffUser } from '../api/staff'
import { canOpenPage } from '../pageAccess'
import { extractKnownErrorCode, getApiErrorMessage } from '../errorMessages'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { EditIcon, PlusIcon, SpinnerIcon } from '../icons'
import { BTN_EDIT, BTN_GHOST, BTN_POSITIVE, BTN_PRIMARY, btnDanger, btnWarning, EmptyPanel, ErrorPanel, Field, INPUT, LoadingPanel, Pill } from '../manage/kit'
import { manageCopy } from '../manage/text'
import { describeLoadError } from '../loadError'

export type StaffPageProps = {
  t: T
  lang: Lang
  api: Api
  roles: readonly string[]
  currentUserId?: string
  onToast: (message: string, kind?: 'success' | 'error') => void
}

type Tab = 'staff' | 'invitations'

type Data = {
  staff: StaffUser[]
  invitations: StaffInvitation[]
  roles: RoleSummary[]
  branches: BranchDetails[]
}

const PHONE_RE = /^\+?[0-9\s\-()]{7,20}$/
const RESEND_COOLDOWN_MS = 60_000
const STAFF_INPUT = `${INPUT} !h-11 !text-[15px]`
const STAFF_BTN_PRIMARY = `${BTN_PRIMARY} !text-sm`
const STAFF_BTN_EDIT = `${BTN_EDIT} !text-sm`
const STAFF_BTN_REACTIVATE = `${BTN_POSITIVE} !text-sm`
const deactivateButtonClass = (confirming: boolean) => `${btnWarning(confirming)} !text-sm`
const dangerButtonClass = (confirming: boolean) => `${btnDanger(confirming)} !text-sm`

const INVITATION_TONES: Record<InvitationStatus, 'good' | 'gold' | 'muted'> = {
  Pending: 'gold',
  Accepted: 'good',
  Expired: 'muted',
  Cancelled: 'muted',
}

function branchDisplayName(branch: BranchDetails | undefined, fallbackId: string, lang: Lang): string {
  if (!branch) return fallbackId
  return lang === 'ar' ? branch.nameAr || branch.nameEn : branch.nameEn || branch.nameAr
}

function resolveStaffError(
  cause: unknown,
  lang: Lang,
  s: { emailTaken: string; roleOrBranch: string; invalid: string },
  fallback: string,
): string {
  if (cause instanceof ApiError) {
    const code = extractKnownErrorCode(cause.fieldErrors)
    const known = getApiErrorMessage(code, lang)
    if (known) return known
    if (cause.code === 'rateLimited') {
      return getApiErrorMessage('RateLimit.Exceeded', lang) ?? fallback
    }
    const fields = Object.keys(cause.fieldErrors)
    if (fields.some((key) => /email/i.test(key))) return s.emailTaken
    if (fields.some((key) => /role|branch/i.test(key))) return s.roleOrBranch
    if (fields.some((key) => /name|phone/i.test(key))) return s.invalid
  }
  return fallback
}

export default function StaffPage({ t, lang, api, roles, currentUserId, onToast }: StaffPageProps) {
  const c = manageCopy[lang]
  const s = c.staff
  const owner = canOpenPage('staff', null, roles)
  const [tab, setTab] = useState<Tab>('staff')
  const [data, setData] = useState<Data>({ staff: [], invitations: [], roles: [], branches: [] })
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [staffStatusFilter, setStaffStatusFilter] = useState<'all' | StaffStatus>('all')
  const [inviteStatusFilter, setInviteStatusFilter] = useState<'all' | InvitationStatus>('all')
  const [inviting, setInviting] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null)
  const [editingBranches, setEditingBranches] = useState<StaffUser | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<string | null>(null)
  const [confirmCancelInviteId, setConfirmCancelInviteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [resendUntilById, setResendUntilById] = useState<Record<string, number>>({})
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!owner) return
    let cancelled = false
    setState('loading')
    Promise.all([
      api.listStaff({ pageSize: 100 }),
      api.listStaffInvitations({ pageSize: 100 }),
      api.listRoles(),
      api.listBranches({ pageSize: 100 }),
    ])
      .then(([staff, invitations, roleList, branches]) => {
        if (cancelled) return
        setNowMs(Date.now())
        setData({ staff: staff.items, invitations: invitations.items, roles: roleList, branches: branches.items })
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

  const filteredStaff = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return data.staff.filter((user) => {
      if (staffStatusFilter !== 'all' && user.status !== staffStatusFilter) return false
      if (!needle) return true
      return user.fullName.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle)
    })
  }, [data.staff, search, staffStatusFilter])

  const filteredInvitations = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return data.invitations.filter((inv) => {
      if (inviteStatusFilter !== 'all' && inv.status !== inviteStatusFilter) return false
      if (!needle) return true
      return inv.fullName.toLowerCase().includes(needle) || inv.email.toLowerCase().includes(needle)
    })
  }, [data.invitations, search, inviteStatusFilter])

  const getResendCooldownSeconds = useCallback(
    (inv: StaffInvitation, atMs: number): number => {
      const serverSentAt = inv.lastSentAtUtc ? Date.parse(inv.lastSentAtUtc) : NaN
      const serverUntil = Number.isFinite(serverSentAt) ? serverSentAt + RESEND_COOLDOWN_MS : 0
      const localUntil = resendUntilById[inv.id] ?? 0
      const until = Math.max(serverUntil, localUntil)
      if (until <= atMs) return 0
      return Math.ceil((until - atMs) / 1000)
    },
    [resendUntilById],
  )

  const hasActiveResendCooldown = useMemo(
    () =>
      data.invitations.some(
        (inv) => (inv.status === 'Pending' || inv.status === 'Expired') && getResendCooldownSeconds(inv, nowMs) > 0,
      ),
    [data.invitations, getResendCooldownSeconds, nowMs],
  )

  useEffect(() => {
    if (!hasActiveResendCooldown) return
    const interval = window.setInterval(() => setNowMs(Date.now()), 1_000)
    return () => window.clearInterval(interval)
  }, [hasActiveResendCooldown])

  if (!owner) return <EmptyPanel text={c.noAccess} />

  const run = async (id: string, action: () => Promise<void>, message: string, refresh = true) => {
    setBusyId(id)
    try {
      await action()
      onToast(message)
      if (refresh) reload()
    } catch (cause) {
      onToast(resolveStaffError(cause, lang, s, c.saveError), 'error')
    } finally {
      setBusyId(null)
      setConfirmDeleteId(null)
      setConfirmDeactivateId(null)
      setConfirmCancelInviteId(null)
    }
  }

  const handleResendInvitation = async (inv: StaffInvitation) => {
    if (getResendCooldownSeconds(inv, Date.now()) > 0) return
    setBusyId(inv.id)
    try {
      await api.resendStaffInvitation(inv.id)
      const now = Date.now()
      setNowMs(now)
      setResendUntilById((prev) => ({ ...prev, [inv.id]: now + RESEND_COOLDOWN_MS }))
      onToast(s.resent)
      reload()
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        (cause.code === 'rateLimited' || extractKnownErrorCode(cause.fieldErrors) === 'StaffInvitation.ResendCooldown')
      ) {
        const now = Date.now()
        setNowMs(now)
        setResendUntilById((prev) => ({ ...prev, [inv.id]: now + RESEND_COOLDOWN_MS }))
      }
      onToast(resolveStaffError(cause, lang, s, c.saveError), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const nonOwnerRoles = data.roles.filter((role) => role.kind !== 'Owner')

  return (
    <div className="text-[15px] [&_label]:!text-sm [&_span.inline-flex]:!text-xs">
      <PageHeading
        title={s.title}
        subtitle={s.subtitle}
        action={
          <button type="button" onClick={() => setInviting(true)} className={`${BTN_PRIMARY} min-h-11 text-sm`}>
            <PlusIcon className="h-4 w-4" />
            {s.invite}
          </button>
        }
      />

      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label={s.title} className="inline-flex rounded-xl border border-line bg-white p-1 shadow-card">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'staff'}
                onClick={() => setTab('staff')}
                className={`min-h-10 rounded-lg px-4 text-sm font-bold transition-colors ${
                  tab === 'staff' ? 'bg-brand-600 text-white' : 'text-stone-600 hover:text-brand-700'
                }`}
              >
                {s.staffTab} ({data.staff.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'invitations'}
                onClick={() => setTab('invitations')}
                className={`min-h-10 rounded-lg px-4 text-sm font-bold transition-colors ${
                  tab === 'invitations' ? 'bg-brand-600 text-white' : 'text-stone-600 hover:text-brand-700'
                }`}
              >
                {s.invitationsTab} ({data.invitations.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={s.searchPlaceholder}
                aria-label={s.searchPlaceholder}
                className={`${STAFF_INPUT} !w-64`}
              />
              {tab === 'staff' ? (
                <select
                  aria-label={s.allStatuses}
                  value={staffStatusFilter}
                  onChange={(event) => setStaffStatusFilter(event.target.value as 'all' | StaffStatus)}
                  className={`${STAFF_INPUT} !w-44`}
                >
                  <option value="all">{s.allStatuses}</option>
                  <option value="Active">{s.statuses.Active}</option>
                  <option value="Inactive">{s.statuses.Inactive}</option>
                </select>
              ) : (
                <select
                  aria-label={s.allStatuses}
                  value={inviteStatusFilter}
                  onChange={(event) => setInviteStatusFilter(event.target.value as 'all' | InvitationStatus)}
                  className={`${STAFF_INPUT} !w-44`}
                >
                  <option value="all">{s.allStatuses}</option>
                  <option value="Pending">{s.invitationStatuses.Pending}</option>
                  <option value="Expired">{s.invitationStatuses.Expired}</option>
                </select>
              )}
            </div>
          </div>

          {tab === 'staff' && (
            <>
              {filteredStaff.length === 0 && <EmptyPanel text={s.empty} />}
              <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {filteredStaff.map((user) => {
                  const targetIsOwner =
                    user.role === 'Owner' ||
                    user.role === 'RestaurantOwner' ||
                    data.roles.find((role) => role.id === user.roleId)?.kind === 'Owner'
                  const isSelf = Boolean(currentUserId && user.id === currentUserId)
                  const locked = targetIsOwner
                  return (
                    <li key={user.id} className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 shadow-card">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="break-words text-base font-extrabold text-stone-800">{user.fullName}</h3>
                            {isSelf && <Pill tone="gold">{s.you}</Pill>}
                          </div>
                          <p className="mt-1 break-all text-sm text-stone-500" dir="ltr">{user.email}</p>
                          {user.phone && <p className="mt-0.5 text-sm text-stone-500" dir="ltr">{user.phone}</p>}
                        </div>
                        {user.status && (
                          <Pill tone={user.status === 'Active' ? 'good' : 'muted'}>{s.statuses[user.status]}</Pill>
                        )}
                      </div>

                      <Field id={`role-${user.id}`} label={s.role}>
                        <select
                          id={`role-${user.id}`}
                          value={user.roleId ?? ''}
                          disabled={locked || busyId === user.id}
                          onChange={(event) => void run(user.id, () => api.changeStaffRole(user.id, event.target.value), c.saved)}
                          className={STAFF_INPUT}
                        >
                          {user.roleId === null && <option value="">{user.role}</option>}
                          {data.roles.filter((role) => role.kind !== 'Owner' || role.id === user.roleId).map((role) => (
                            <option key={role.id} value={role.id}>{role.name}</option>
                          ))}
                        </select>
                      </Field>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-stone-600">{s.branches}:</span>
                        {user.branchIds.length === 0 && <span className="text-sm text-stone-400">—</span>}
                        {user.branchIds.map((id) => {
                          const branch = data.branches.find((item) => item.id === id)
                          return <Pill key={id} tone="muted">{branchDisplayName(branch, id, lang)}</Pill>
                        })}
                        {!locked && (
                          <button
                            type="button"
                            onClick={() => setEditingBranches(user)}
                            aria-label={s.editBranches}
                            title={s.editBranches}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-line-strong bg-white text-ink-700 transition-colors hover:border-ink-500/40 hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                          >
                            <EditIcon className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {!locked && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === user.id}
                            onClick={() => setEditingStaff(user)}
                            className={STAFF_BTN_EDIT}
                          >
                            {c.edit}
                          </button>
                          {!isSelf && user.status === 'Active' && (
                            <button
                              type="button"
                              disabled={busyId === user.id}
                              onClick={() => (confirmDeactivateId === user.id ? void run(user.id, () => api.deactivateStaff(user.id), s.deactivated) : setConfirmDeactivateId(user.id))}
                              className={deactivateButtonClass(confirmDeactivateId === user.id)}
                            >
                              {confirmDeactivateId === user.id ? s.confirmDeactivate : s.deactivate}
                            </button>
                          )}
                          {user.status === 'Inactive' && (
                            <button
                              type="button"
                              disabled={busyId === user.id}
                              onClick={() => void run(user.id, () => api.reactivateStaff(user.id), s.reactivated)}
                              className={STAFF_BTN_REACTIVATE}
                            >
                              {s.reactivate}
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === user.id}
                              onClick={() => (confirmDeleteId === user.id ? void run(user.id, () => api.deleteStaff(user.id), c.deleted) : setConfirmDeleteId(user.id))}
                              className={dangerButtonClass(confirmDeleteId === user.id)}
                            >
                              {confirmDeleteId === user.id ? c.confirmDelete : c.delete}
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          {tab === 'invitations' && (
            <>
              {filteredInvitations.length === 0 && <EmptyPanel text={s.invitationsEmpty} />}
              <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {filteredInvitations.map((inv) => (
                  <li key={inv.id} className="flex min-w-0 flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-base font-extrabold text-stone-800">{inv.fullName}</h3>
                        <p className="mt-1 break-all text-sm text-stone-500" dir="ltr">{inv.email}</p>
                        {inv.phone && <p className="mt-0.5 text-sm text-stone-500" dir="ltr">{inv.phone}</p>}
                      </div>
                      <Pill tone={INVITATION_TONES[inv.status]}>{s.invitationStatuses[inv.status]}</Pill>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-sm text-stone-700">
                      <span className="font-bold">{s.role}:</span>
                      <span>{inv.roleName}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-stone-600">{s.branches}:</span>
                      {inv.branchIds.map((id) => {
                        const branch = data.branches.find((item) => item.id === id)
                        return <Pill key={id} tone="muted">{branchDisplayName(branch, id, lang)}</Pill>
                      })}
                    </div>

                    {inv.expiresAtUtc && (
                      <p className="text-[13px] text-stone-500">
                        {s.expiresAt}: <span dir="ltr">{new Date(inv.expiresAtUtc).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US')}</span>
                      </p>
                    )}

                    {(inv.status === 'Pending' || inv.status === 'Expired') && (() => {
                      const cooldownSec = getResendCooldownSeconds(inv, nowMs)
                      return (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyId === inv.id || cooldownSec > 0}
                            onClick={() => void handleResendInvitation(inv)}
                            className={`${STAFF_BTN_PRIMARY} tabular-nums`}
                          >
                            {cooldownSec > 0
                              ? `${s.resendWait} ${cooldownSec}${lang === 'ar' ? ' ث' : 's'}`
                              : s.resend}
                          </button>
                          {inv.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => (confirmCancelInviteId === inv.id ? void run(inv.id, () => api.cancelStaffInvitation(inv.id), s.invitationCancelled) : setConfirmCancelInviteId(inv.id))}
                              className={dangerButtonClass(confirmCancelInviteId === inv.id)}
                            >
                              {confirmCancelInviteId === inv.id ? s.confirmCancelInvitation : s.cancelInvitation}
                            </button>
                          )}
                        </div>
                      )
                    })()}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {inviting && (
        <StaffFormModal
          t={t}
          lang={lang}
          api={api}
          mode="invite"
          roles={nonOwnerRoles}
          branches={data.branches}
          onClose={() => setInviting(false)}
          onDone={() => {
            setInviting(false)
            setTab('invitations')
            onToast(s.invited)
            reload()
          }}
        />
      )}

      {editingStaff && (
        <StaffFormModal
          t={t}
          lang={lang}
          api={api}
          mode="edit"
          staff={editingStaff}
          roles={nonOwnerRoles}
          branches={data.branches}
          onClose={() => setEditingStaff(null)}
          onDone={() => {
            setEditingStaff(null)
            onToast(s.staffUpdated)
            reload()
          }}
        />
      )}

      {editingBranches && (
        <BranchForm
          t={t}
          lang={lang}
          api={api}
          user={editingBranches}
          branches={data.branches}
          onClose={() => setEditingBranches(null)}
          onDone={(message) => {
            setEditingBranches(null)
            onToast(message)
            reload()
          }}
        />
      )}
    </div>
  )
}

function BranchForm({ t, lang, api, user, branches, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  user: StaffUser
  branches: BranchDetails[]
  onClose: () => void
  onDone: (message: string) => void
}) {
  const c = manageCopy[lang]
  const s = c.staff
  const [branchIds, setBranchIds] = useState<string[]>(user.branchIds)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toggle = (id: string) => setBranchIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]))

  const submit = async () => {
    if (branchIds.length === 0) {
      setError(s.atLeastOneBranch)
      return
    }
    setSaving(true)
    try {
      await api.updateStaffBranches(user.id, branchIds)
      onDone(s.branchesUpdated)
    } catch (cause) {
      setError(resolveStaffError(cause, lang, s, c.saveError))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={s.editBranches}
      subtitle={user.fullName}
      closeLabel={t.actions.close}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
          <button type="button" disabled={saving || branchIds.length === 0} onClick={() => void submit()} className={BTN_PRIMARY}>
            {saving && <SpinnerIcon className="h-4 w-4" />}
            {c.save}
          </button>
        </div>
      }
    >
      <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700">{error}</p>}
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-stone-700">{s.branches}</legend>
          <div className="flex flex-wrap gap-3">
            {branches.map((branch) => (
              <label key={branch.id} className="flex items-center gap-2 text-[15px] text-stone-700">
                <input type="checkbox" checked={branchIds.includes(branch.id)} onChange={() => toggle(branch.id)} />
                {branchDisplayName(branch, branch.id, lang)}
              </label>
            ))}
          </div>
          {branchIds.length === 0 && <p className="mt-2 text-xs font-semibold text-stone-500">{s.atLeastOneBranch}</p>}
        </fieldset>
      </form>
    </Modal>
  )
}

function StaffFormModal({ t, lang, api, mode, staff, roles, branches, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  mode: 'invite' | 'edit'
  staff?: StaffUser
  roles: RoleSummary[]
  branches: BranchDetails[]
  onClose: () => void
  onDone: () => void
}) {
  const c = manageCopy[lang]
  const s = c.staff
  const [fullName, setFullName] = useState(staff?.fullName ?? '')
  const [email, setEmail] = useState(staff?.email ?? '')
  const [phone, setPhone] = useState(staff?.phone ?? '')
  const [roleId, setRoleId] = useState(staff?.roleId ?? roles[0]?.id ?? '')
  const [branchIds, setBranchIds] = useState<string[]>(
    staff ? staff.branchIds : branches.filter((b) => b.isPrimary).map((b) => b.id),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toggle = (id: string) => setBranchIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  const submit = async () => {
    const trimmedPhone = phone.trim()
    if (
      fullName.trim().length < 2 ||
      (mode === 'invite' && !/^\S+@\S+\.\S+$/.test(email.trim())) ||
      (trimmedPhone && (trimmedPhone.length > 50 || !PHONE_RE.test(trimmedPhone))) ||
      !roleId ||
      branchIds.length === 0
    ) {
      setError(s.invalid)
      return
    }
    setSaving(true)
    try {
      if (mode === 'invite') {
        await api.inviteStaff({ fullName: fullName.trim(), email: email.trim(), phone: trimmedPhone || null, roleId, branchIds })
      } else if (staff) {
        await api.updateStaff(staff.id, { fullName: fullName.trim(), phone: trimmedPhone || null, roleId, branchIds })
      }
      onDone()
    } catch (cause) {
      setError(resolveStaffError(cause, lang, s, c.saveError))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'invite' ? s.invite : s.editStaff}
      subtitle={mode === 'edit' ? staff?.email : undefined}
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
        <Field id="staff-name" label={s.fullName}>
          <input id="staff-name" type="text" maxLength={200} value={fullName} onChange={(event) => setFullName(event.target.value)} className={STAFF_INPUT} />
        </Field>
        {mode === 'invite' && (
          <Field id="staff-email" label={s.email}>
            <input id="staff-email" type="email" dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} className={`${STAFF_INPUT} text-start`} />
          </Field>
        )}
        <Field id="staff-phone" label={s.phone}>
          <input id="staff-phone" type="tel" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} className={`${STAFF_INPUT} text-start`} />
        </Field>
        <Field id="staff-role" label={s.role}>
          <select id="staff-role" value={roleId} onChange={(event) => setRoleId(event.target.value)} className={STAFF_INPUT}>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-bold text-stone-700">{s.branches}</legend>
          <div className="flex flex-wrap gap-3">
            {branches.map((branch) => (
              <label key={branch.id} className="flex items-center gap-2 text-[15px] text-stone-700">
                <input type="checkbox" checked={branchIds.includes(branch.id)} onChange={() => toggle(branch.id)} />
                {branchDisplayName(branch, branch.id, lang)}
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}
