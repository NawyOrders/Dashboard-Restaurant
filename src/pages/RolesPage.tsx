import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Api } from '../api'
import type { PermissionInfo, RoleSummary, RoleTemplate } from '../api/roles'
import { can, PERMISSIONS } from '../authz'
import { canOpenPage } from '../pageAccess'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { ChevronDownIcon, EditIcon, PlusIcon, SearchIcon, SpinnerIcon } from '../icons'
import { BTN_EDIT, BTN_GHOST, BTN_INFO, BTN_POSITIVE, BTN_PRIMARY, btnDanger, EmptyPanel, ErrorPanel, Field, INPUT, LoadingPanel, Pill } from '../manage/kit'
import { manageCopy } from '../manage/text'
import { countNoun } from '../plural'
import { describeLoadError } from '../loadError'

export type RolesPageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  onToast: (message: string, kind?: 'success' | 'error') => void
}

/**
 * Role descriptions come from the server, which seeds them in English. In the
 * Arabic UI an English-only line reads as a bug, so it is hidden instead of
 * shown untranslated; a description in the reader's script is kept.
 */
function descriptionFor(lang: Lang, description: string | null | undefined): string | null {
  const text = description?.trim()
  if (!text) return null
  const hasArabic = /[\u0600-\u06FF]/.test(text)
  const hasLatin = /[A-Za-z]/.test(text)
  if (lang === 'ar') return hasArabic || !hasLatin ? text : null
  return hasLatin || !hasArabic ? text : null
}

// Display order for the assignable permission groups; unknown modules follow
const GROUP_ORDER = ['orders', 'payments', 'branches', 'reports']

const ROLE_INPUT = `${INPUT} !min-h-11 !text-[15px]`

export default function RolesPage({ t, lang, api, permissions, onToast }: RolesPageProps) {
  const c = manageCopy[lang]
  const r = c.roles
  const canView = canOpenPage('roles', permissions)
  const canManage = can(permissions, PERMISSIONS.rolesManage)
  const [roles, setRoles] = useState<RoleSummary[]>([])
  const [catalog, setCatalog] = useState<PermissionInfo[]>([])
  const [templates, setTemplates] = useState<RoleTemplate[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<{ role: RoleSummary | null } | null>(null)

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    setState('loading')
    Promise.all([api.listRoles(), api.listPermissions(), api.listRoleTemplates()])
      .then(([list, permissionList, templateList]) => {
        if (cancelled) return
        setRoles(list)
        setCatalog(permissionList)
        setTemplates(templateList)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (!cancelled) { setLoadFailure(caught); setState('error') }
      })
    return () => {
      cancelled = true
    }
  }, [api, canView, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  if (!canView) return <EmptyPanel text={c.noAccess} />

  return (
    <div className="text-[15px] [&_label]:!text-sm [&_span.inline-flex]:!text-xs">
      <PageHeading
        title={r.title}
        subtitle={r.subtitle}
        action={
          canManage && (
            <button type="button" onClick={() => setEditing({ role: null })} className={`${BTN_PRIMARY} min-h-11 text-sm`}>
              <PlusIcon className="h-4 w-4" />
              {r.add}
            </button>
          )
        }
      />
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={describeLoadError(loadFailure, lang)} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && (
        <section>
          {roles.length === 0 && <EmptyPanel text={r.empty} />}
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <li key={role.id} className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-line bg-white p-5 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words text-base font-extrabold text-stone-800">{role.name}</h3>
                  <Pill tone={role.kind === 'Custom' ? 'good' : 'gold'}>{r.kinds[role.kind]}</Pill>
                </div>
                {descriptionFor(lang, role.description) && (
                  <p className="text-sm text-stone-500">{descriptionFor(lang, role.description)}</p>
                )}
                <p className="text-sm text-stone-500">
                  {countNoun(lang, 'staff', role.staffCount)} · {countNoun(lang, 'permissions', role.permissionKeys.length)}
                </p>
                {canManage && !role.isProtected && (
                  <div className="mt-1">
                    <button type="button" onClick={() => setEditing({ role })} className={`${BTN_EDIT} min-h-10 px-3.5 text-sm`}>
                      <EditIcon className="h-4 w-4" />
                      {c.edit}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {editing && (
        <RoleForm
          t={t}
          lang={lang}
          api={api}
          role={editing.role}
          catalog={catalog}
          templates={templates}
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

function RoleForm({ t, lang, api, role, catalog, templates, onClose, onDone }: {
  t: T
  lang: Lang
  api: Api
  role: RoleSummary | null
  catalog: PermissionInfo[]
  templates: RoleTemplate[]
  onClose: () => void
  onDone: (message: string) => void
}) {
  const c = manageCopy[lang]
  const r = c.roles
  const [step, setStep] = useState<'template' | 'form'>(!role && templates.length > 0 ? 'template' : 'form')
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [keys, setKeys] = useState<string[]>(role?.permissionKeys ?? [])
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permissionSearch, setPermissionSearch] = useState('')
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})

  const { dependsOn, dependedOnBy } = useMemo(() => buildDependencyMaps(catalog), [catalog])
  const byKey = useMemo(() => new Map(catalog.map((item) => [item.key, item])), [catalog])
  const selected = useMemo(() => new Set(keys), [keys])
  const groups = useMemo(() => groupPermissions(catalog), [catalog])

  const label = (item: PermissionInfo) => (lang === 'ar' ? item.nameAr || item.nameEn : item.nameEn || item.nameAr)
  const secondaryLabel = (item: PermissionInfo) => (lang === 'ar' ? item.nameEn : item.nameAr)
  const descriptionOf = (item: PermissionInfo) =>
    lang === 'ar' ? item.descriptionAr || item.descriptionEn : item.descriptionEn || item.descriptionAr
  const groupLabel = (items: PermissionInfo[]) => {
    const first = items[0]
    if (!first) return ''
    return lang === 'ar' ? first.groupNameAr || first.groupNameEn || first.module : first.groupNameEn || first.module
  }

  const nameValid = name.trim().length > 0 && name.length <= 100
  const canSave = nameValid && description.length <= 500 && keys.length > 0
  const searchNeedle = permissionSearch.trim().toLowerCase()

  const filteredGroups = useMemo(() => {
    if (!searchNeedle) return groups
    return groups
      .map(([module, items]) => {
        const groupTitle = groupLabel(items).toLowerCase()
        if (groupTitle.includes(searchNeedle) || module.toLowerCase().includes(searchNeedle)) {
          return [module, items] as [string, PermissionInfo[]]
        }
        const matched = items.filter((item) =>
          [item.nameAr, item.nameEn, item.descriptionAr ?? '', item.descriptionEn ?? '', item.key]
            .some((text) => text.toLowerCase().includes(searchNeedle)),
        )
        return [module, matched] as [string, PermissionInfo[]]
      })
      .filter(([, items]) => items.length > 0)
  }, [groups, searchNeedle])

  const allExpanded = groups.length > 0 && groups.every(([module]) => Boolean(openGroups[module]))
  const allCatalogSelected = catalog.length > 0 && catalog.every((item) => selected.has(item.key))

  const toggleGroupOpen = (module: string) => {
    setOpenGroups((current) => ({ ...current, [module]: !current[module] }))
  }

  const setAllOpen = (open: boolean) => {
    setOpenGroups(Object.fromEntries(groups.map(([module]) => [module, open])))
  }

  const toggleAllCatalog = () => {
    setKeys(allCatalogSelected ? [] : catalog.map((item) => item.key))
  }

  const toggle = (key: string) => {
    setKeys((current) => {
      const set = new Set(current)
      return set.has(key) ? [...removeWithDependents(key, set, dependedOnBy)] : [...addWithDeps(key, set, dependsOn)]
    })
  }

  const toggleGroup = (items: PermissionInfo[]) => {
    setKeys((current) => {
      const set = new Set(current)
      if (items.every((item) => set.has(item.key))) {
        let next = set
        for (const item of items) if (next.has(item.key)) next = removeWithDependents(item.key, next, dependedOnBy)
        return [...next]
      }
      let next = set
      for (const item of items) next = addWithDeps(item.key, next, dependsOn)
      return [...next]
    })
  }

  const applyTemplate = (template: RoleTemplate) => {
    setName(lang === 'ar' ? template.nameAr || template.nameEn : template.nameEn || template.nameAr)
    setKeys(template.permissionKeys)
    setError(null)
    setStep('form')
  }

  const submit = async () => {
    if (!canSave) {
      setError(nameValid ? r.permissionsRequired : r.invalid)
      return
    }
    setSaving(true)
    try {
      const text = description.trim() || null
      if (role) {
        await api.updateRole(role.id, { name: name.trim(), description: text })
        await api.replaceRolePermissions(role.id, keys)
      } else {
        await api.createRole({ name: name.trim(), description: text, permissionKeys: keys })
      }
      onDone(c.saved)
    } catch {
      setError(c.saveError)
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!role) return
    setSaving(true)
    try {
      await api.deleteRole(role.id)
      onDone(c.deleted)
    } catch {
      setError(c.saveError)
      setSaving(false)
    }
  }

  if (step === 'template') {
    return (
      <Modal
        open
        onClose={onClose}
        title={r.add}
        closeLabel={t.actions.close}
        size="lg"
        footer={
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
          </div>
        }
      >
        <div>
          <p className="mb-3 text-sm font-bold text-stone-600">{r.templates}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => applyTemplate(template)}
                className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-white p-4 text-start transition-colors hover:border-brand-600 hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                <span className="text-base font-extrabold text-stone-800">
                  {lang === 'ar' ? template.nameAr || template.nameEn : template.nameEn || template.nameAr}
                </span>
                <span className="text-sm text-stone-500" dir={lang === 'ar' ? 'ltr' : 'rtl'}>
                  {lang === 'ar' ? template.nameEn : template.nameAr}
                </span>
                <span className="mt-1 text-xs font-bold text-brand-700">
                  {template.permissionKeys.length} {r.permissionsCount}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setStep('form')} className={`${BTN_INFO} mt-3 w-full justify-center text-sm`}>
            {r.templatesBlank}
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={role ? r.edit : r.add}
      closeLabel={t.actions.close}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {role?.canBeDeleted && (
              <button type="button" disabled={saving} onClick={() => (confirming ? void remove() : setConfirming(true))} className={btnDanger(confirming)}>
                {confirming ? c.confirmDelete : c.delete}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={BTN_GHOST}>{c.cancel}</button>
            <button type="button" disabled={saving || !canSave} onClick={() => void submit()} className={BTN_PRIMARY}>
              {saving && <SpinnerIcon className="h-4 w-4" />}
              {c.save}
            </button>
          </div>
        </div>
      }
    >
      <form className="grid gap-4 text-[15px] [&_label]:!text-sm" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-sm font-bold text-error-700">{error}</p>}
        <Field id="role-name" label={r.name}>
          <input id="role-name" type="text" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className={ROLE_INPUT} />
        </Field>
        <Field id="role-description" label={r.description}>
          <textarea id="role-description" rows={2} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} className={`${INPUT} !text-[15px]`} />
        </Field>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-stone-700">{r.permissions}</p>
              <Pill tone={keys.length > 0 ? 'good' : 'muted'}>
                {keys.length} / {catalog.length}
              </Pill>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAllCatalog}
                className={`${allCatalogSelected ? btnDanger(false) : BTN_POSITIVE} !min-h-8 !px-3 !text-xs`}
              >
                {allCatalogSelected ? r.clearAll : r.selectAll}
              </button>
              <button
                type="button"
                onClick={() => setAllOpen(!allExpanded)}
                className={`${BTN_INFO} !min-h-8 !px-3 !text-xs`}
              >
                {allExpanded ? r.collapseAll : r.expandAll}
              </button>
            </div>
          </div>

          <div className="relative">
            <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={permissionSearch}
              onChange={(event) => setPermissionSearch(event.target.value)}
              placeholder={r.searchPermissions}
              aria-label={r.searchPermissions}
              className={`${ROLE_INPUT} !ps-9`}
            />
          </div>

          {filteredGroups.length === 0 && (
            <p className="rounded-xl border border-line bg-cream-50/50 px-4 py-3 text-center text-sm font-semibold text-stone-500">
              {r.noMatchingPermissions}
            </p>
          )}

          <div className="grid gap-3">
            {filteredGroups.map(([module, items]) => {
              const count = items.filter((item) => selected.has(item.key)).length
              const all = count === items.length && items.length > 0
              const some = count > 0 && !all
              const isOpen = Boolean(searchNeedle) || Boolean(openGroups[module])
              const titleText = groupLabel(items)
              return (
                <fieldset
                  key={module}
                  aria-labelledby={`role-group-${module}`}
                  className={`overflow-hidden rounded-2xl border transition-colors ${
                    count > 0 ? 'border-brand-200 bg-brand-50/20' : 'border-line bg-cream-50/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleGroupOpen(module)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                    >
                      <ChevronDownIcon
                        className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${isOpen ? 'rotate-180 text-brand-600' : ''}`}
                      />
                      <span id={`role-group-${module}`} className="truncate text-[15px] font-extrabold text-stone-800">{titleText}</span>
                      <Pill tone={all ? 'good' : some ? 'gold' : 'muted'}>
                        {count} / {items.length}
                      </Pill>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-cream-50/70 px-3 py-1.5 text-xs font-bold text-stone-700 transition-colors hover:border-brand-300 hover:bg-brand-50">
                      <input
                        type="checkbox"
                        checked={all}
                        ref={(node) => {
                          if (node) node.indeterminate = some
                        }}
                        onChange={() => toggleGroup(items)}
                      />
                      {r.selectAll}
                    </label>
                  </div>

                  {isOpen && (
                    <div className="grid gap-2.5 border-t border-line/80 p-3 sm:grid-cols-2">
                      {items.map((item) => {
                        const isChecked = selected.has(item.key)
                        const secondary = secondaryLabel(item)
                        const hint = item.dependsOn
                          .map((key) => {
                            const dependency = byKey.get(key)
                            return dependency ? label(dependency) : key
                          })
                          .join(', ')
                        return (
                          <label
                            key={item.key}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition-colors ${
                              isChecked
                                ? 'border-brand-300 bg-white shadow-sm'
                                : 'border-line/80 bg-white/80 hover:border-line-strong hover:bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="mt-1 h-4 w-4 shrink-0 accent-brand-600"
                              checked={isChecked}
                              onChange={() => toggle(item.key)}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block font-bold text-stone-800">
                                {label(item)}
                                {secondary && secondary !== label(item) && (
                                  <span className="font-medium text-stone-400"> · <span dir={lang === 'ar' ? 'ltr' : 'rtl'}>{secondary}</span></span>
                                )}
                              </span>
                              {descriptionOf(item) && (
                                <span className="mt-0.5 block text-[13px] leading-snug text-stone-500">{descriptionOf(item)}</span>
                              )}
                              {hint && (
                                <span className="mt-1.5 inline-flex rounded-md bg-gold-50 px-2 py-0.5 text-[11px] font-semibold text-gold-800">
                                  {r.dependsOn}: {hint}
                                </span>
                              )}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </fieldset>
              )
            })}
          </div>
          {!canSave && (
            <p aria-live="polite" className="mt-1 text-xs font-semibold text-stone-500">
              {nameValid ? r.permissionsRequired : r.invalid}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}

function groupPermissions(catalog: PermissionInfo[]): Array<[string, PermissionInfo[]]> {
  const map = new Map<string, PermissionInfo[]>()
  for (const item of catalog) {
    const list = map.get(item.module)
    if (list) list.push(item)
    else map.set(item.module, [item])
  }
  const rank = (module: string) => {
    const index = GROUP_ORDER.indexOf(module)
    return index === -1 ? GROUP_ORDER.length : index
  }
  return [...map.entries()].sort(([a], [b]) => rank(a) - rank(b))
}

function buildDependencyMaps(catalog: PermissionInfo[]) {
  const dependsOn = new Map<string, string[]>()
  const dependedOnBy = new Map<string, string[]>()
  for (const perm of catalog) {
    dependsOn.set(perm.key, perm.dependsOn)
    for (const dep of perm.dependsOn) {
      const list = dependedOnBy.get(dep) ?? []
      list.push(perm.key)
      dependedOnBy.set(dep, list)
    }
  }
  return { dependsOn, dependedOnBy }
}

// Checking a permission selects every prerequisite, transitively.
function addWithDeps(key: string, current: Set<string>, dependsOn: Map<string, string[]>): Set<string> {
  const next = new Set(current)
  const queue = [key]
  while (queue.length > 0) {
    const item = queue.pop()!
    if (next.has(item)) continue
    next.add(item)
    for (const dep of dependsOn.get(item) ?? []) {
      if (!next.has(dep)) queue.push(dep)
    }
  }
  return next
}

// Unchecking a permission unchecks everything that requires it, transitively
function removeWithDependents(key: string, current: Set<string>, dependedOnBy: Map<string, string[]>): Set<string> {
  const next = new Set(current)
  const queue = [key]
  while (queue.length > 0) {
    const item = queue.pop()!
    next.delete(item)
    for (const dependent of dependedOnBy.get(item) ?? []) {
      if (next.has(dependent)) queue.push(dependent)
    }
  }
  return next
}
