import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Api } from '../api'
import type { PermissionInfo, RoleSummary, RoleTemplate } from '../api/roles'
import { can, canAny, PERMISSIONS } from '../authz'
import type { Lang, T } from '../i18n'
import { Modal } from '../components/Modal'
import { PageHeading } from '../components/PageHeading'
import { EditIcon, PlusIcon, SpinnerIcon } from '../icons'
import { BTN_GHOST, BTN_PRIMARY, EmptyPanel, ErrorPanel, Field, INPUT, LoadingPanel, Pill } from '../manage/kit'
import { manageCopy } from '../manage/text'

export type RolesPageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  onToast: (message: string) => void
}

// Display order for the assignable permission groups; unknown modules follow.
const GROUP_ORDER = ['orders', 'payments', 'branches', 'reports']

export default function RolesPage({ t, lang, api, permissions, onToast }: RolesPageProps) {
  const c = manageCopy[lang]
  const r = c.roles
  const canView = canAny(permissions, PERMISSIONS.rolesView, PERMISSIONS.rolesManage)
  const canManage = can(permissions, PERMISSIONS.rolesManage)
  const [roles, setRoles] = useState<RoleSummary[]>([])
  const [catalog, setCatalog] = useState<PermissionInfo[]>([])
  const [templates, setTemplates] = useState<RoleTemplate[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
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
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [api, canView, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  if (!canView) return <EmptyPanel text={c.noAccess} />

  return (
    <div>
      <PageHeading
        title={r.title}
        subtitle={r.subtitle}
        action={
          canManage && (
            <button type="button" onClick={() => setEditing({ role: null })} className={BTN_PRIMARY}>
              <PlusIcon className="h-4 w-4" />
              {r.add}
            </button>
          )
        }
      />
      {state === 'loading' && <LoadingPanel text={c.loading} />}
      {state === 'error' && <ErrorPanel text={c.loadError} retry={c.retry} onRetry={reload} />}
      {state === 'ready' && (
        <section>
          {roles.length === 0 && <EmptyPanel text={r.empty} />}
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <li key={role.id} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 break-words text-sm font-extrabold text-stone-800">{role.name}</h3>
                  <Pill tone={role.kind === 'Custom' ? 'good' : 'gold'}>{r.kinds[role.kind]}</Pill>
                </div>
                {role.description && <p className="text-xs text-stone-500">{role.description}</p>}
                <p className="text-xs text-stone-500">
                  {role.staffCount} {r.staffCount} · {role.permissionKeys.length} {r.permissionsCount}
                </p>
                {canManage && !role.isProtected && (
                  <div className="mt-1">
                    <button type="button" onClick={() => setEditing({ role })} className={`${BTN_GHOST} min-h-10 px-3 text-xs`}>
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
          <p className="mb-3 text-xs font-bold text-stone-600">{r.templates}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => applyTemplate(template)}
                className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-line bg-white p-4 text-start transition-colors hover:border-brand-600 hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                <span className="text-sm font-extrabold text-stone-800">
                  {lang === 'ar' ? template.nameAr || template.nameEn : template.nameEn || template.nameAr}
                </span>
                <span className="text-xs text-stone-500" dir={lang === 'ar' ? 'ltr' : 'rtl'}>
                  {lang === 'ar' ? template.nameEn : template.nameAr}
                </span>
                <span className="mt-1 text-[11px] font-bold text-brand-700">
                  {template.permissionKeys.length} {r.permissionsCount}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setStep('form')} className={`${BTN_GHOST} mt-3 w-full justify-center text-xs`}>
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
              <button type="button" disabled={saving} onClick={() => (confirming ? void remove() : setConfirming(true))} className={`${BTN_GHOST} text-brand-700`}>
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
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        {error && <p role="alert" className="rounded-xl bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700">{error}</p>}
        <Field id="role-name" label={r.name}>
          <input id="role-name" type="text" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className={INPUT} />
        </Field>
        <Field id="role-description" label={r.description}>
          <textarea id="role-description" rows={2} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} className={INPUT} />
        </Field>
        <div>
          <p className="mb-2 text-xs font-bold text-stone-600">{r.permissions}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {groups.map(([module, items]) => {
              const count = items.filter((item) => selected.has(item.key)).length
              const all = count === items.length && items.length > 0
              const some = count > 0 && !all
              return (
                <fieldset key={module} className="rounded-xl border border-line p-3">
                  <legend className="px-1 text-xs font-extrabold text-stone-700">{groupLabel(items)}</legend>
                  <label className="flex items-center gap-2 border-b border-line py-1 pb-2 text-xs font-bold text-stone-600">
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
                  {items.map((item) => {
                    const secondary = secondaryLabel(item)
                    const hint = item.dependsOn
                      .map((key) => {
                        const dependency = byKey.get(key)
                        return dependency ? label(dependency) : key
                      })
                      .join(', ')
                    return (
                      <label key={item.key} className="flex items-start gap-2 py-1.5 text-xs text-stone-700">
                        <input type="checkbox" className="mt-0.5" checked={selected.has(item.key)} onChange={() => toggle(item.key)} />
                        <span className="min-w-0">
                          <span className="font-bold">{label(item)}</span>
                          {secondary && secondary !== label(item) && (
                            <span className="text-stone-400"> · <span dir={lang === 'ar' ? 'ltr' : 'rtl'}>{secondary}</span></span>
                          )}
                          {descriptionOf(item) && <span className="block text-stone-500">{descriptionOf(item)}</span>}
                          {hint && <span className="block italic text-stone-400">{r.dependsOn}: {hint}</span>}
                        </span>
                      </label>
                    )
                  })}
                </fieldset>
              )
            })}
          </div>
          {!canSave && (
            <p aria-live="polite" className="mt-2 text-[11px] font-semibold text-stone-500">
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

// Unchecking a permission unchecks everything that requires it, transitively.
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
