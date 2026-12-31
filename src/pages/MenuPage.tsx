import { useCallback, useContext, useEffect, useState } from 'react'
import type { Api } from '../api'
import type { BranchDetails, MenuCategory, MenuItem } from '../api/types'
import { can, PERMISSIONS } from '../authz'
import { useOptionalBranchScope } from '../branches/BranchScopeProvider'
import { BrandContext } from '../brandContext'
import type { Lang, T } from '../i18n'
import { formatOrderTotal } from '../orders'
import { describeLoadError } from '../loadError'
import { PageHeading } from '../components/PageHeading'
import { BrandLogo } from '../components/BrandLogo'
import { MENU_SECTION_PATHS, MenuSectionTabs } from '../components/MenuSectionTabs'
import { BTN_EDIT, EmptyPanel } from '../manage/kit'
import { manageCopy } from '../manage/text'
import AddOnsPage from './AddOnsPage'
import CategoriesPage from './CategoriesPage'
import { ItemForm, loadItemChoices, type CategoryChoice } from './MenuItemsPage'
import {
  BowlIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CupIcon,
  EditIcon,
  FlameIcon,
  PlusIcon,
  SpinnerIcon,
  UtensilsIcon,
} from '../icons'

export type MenuSection = 'items' | 'categories' | 'addons'

export function isMenuSection(value: string | null | undefined): value is MenuSection {
  return value === 'items' || value === 'categories' || value === 'addons'
}

// The three menu sections live behind one page and one navigation entry
export const MENU_SECTION_BY_PATH: Record<string, MenuSection> = {
  '/manage/menu-items': 'items',
  '/manage/categories': 'categories',
  '/manage/addons': 'addons',
}

export const MENU_PATH_BY_SECTION: Record<MenuSection, string> = {
  items: '/manage/menu-items',
  categories: '/manage/categories',
  addons: '/manage/addons',
}

export type MenuPageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  uploadsEnabled: boolean
  onToast: (message: string, kind?: 'success' | 'error') => void
  section: MenuSection
  onSectionChange: (section: MenuSection) => void
}

type LoadState = 'loading' | 'ready' | 'error'

function categoryName(category: MenuCategory, lang: Lang): string {
  return lang === 'ar' ? category.nameAr : category.nameEn
}

function itemName(item: MenuItem, lang: Lang): string {
  return lang === 'ar' ? item.nameAr : item.nameEn
}

function branchName(branch: BranchDetails, lang: Lang): string {
  return (lang === 'ar' ? branch.nameAr : branch.nameEn) || branch.nameAr || branch.id
}

function CategoryIcon({ categoryId, className }: { categoryId: string; className?: string }) {
  if (categoryId === 'grills') return <FlameIcon className={className} />
  if (categoryId === 'starters') return <BowlIcon className={className} />
  return <CupIcon className={className} />
}

export default function MenuPage({
  t,
  lang,
  api,
  permissions,
  uploadsEnabled,
  onToast,
  section,
  onSectionChange,
}: MenuPageProps) {
  const copy = manageCopy[lang]
  const scope = useOptionalBranchScope()
  const brand = useContext(BrandContext)
  const branchId = scope?.selectedBranchId ?? null
  const allowedBranchIds = scope?.allowedBranchIds ?? null
  const allowedKey = allowedBranchIds?.join(',') ?? '*'

  const canView = can(permissions, PERMISSIONS.menuView) || can(permissions, PERMISSIONS.menuEdit)
  const canEdit = can(permissions, PERMISSIONS.menuEdit)
  const canToggleAvailability = can(permissions, PERMISSIONS.menuAvailability) || canEdit

  const [categories, setCategories] = useState<MenuCategory[] | null>(null)
  const [branches, setBranches] = useState<BranchDetails[]>([])
  const [state, setState] = useState<LoadState>('loading')
  const [loadFailure, setLoadFailure] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<{ item: MenuItem | null } | null>(null)
  const [choices, setChoices] = useState<CategoryChoice[] | null>(null)
  const [created, setCreated] = useState<MenuItem[]>([])
  // Which card has its "all branches" menu open (only used when no branch is picked)
  const [allMenuFor, setAllMenuFor] = useState<string | null>(null)

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    setState('loading')
    api
      .listMenu(undefined, branchId)
      .then((data) => {
        if (cancelled) return
        setCategories(data)
        setState('ready')
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setLoadFailure(caught)
        setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [api, canView, branchId, reloadKey])

  // Availability writes need the branch list: one branch when a branch is picked,
  // every branch when the dashboard is scoped to all of them.
  useEffect(() => {
    let cancelled = false
    const allowedSet = allowedBranchIds && allowedBranchIds.length > 0 ? new Set(allowedBranchIds) : null
    api
      .listBranches({ pageSize: 100 })
      .then((page) => {
        if (cancelled) return
        setBranches(allowedSet ? page.items.filter((item) => allowedSet.has(item.id)) : page.items)
      })
      .catch(() => {
        // A failed branch read only blocks availability writes, not the menu itself.
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, allowedKey])

  const activeBranch = branchId ? branches.find((branch) => branch.id === branchId) ?? null : null
  const scopeBranch = branchId ? scope?.branches.find((entry) => entry.id === branchId) ?? null : null
  // Named as soon as the scope or the branch list knows it, so the notice is never
  // wrong while the branch list is still loading.
  const branchLabel = activeBranch
    ? branchName(activeBranch, lang)
    : scopeBranch
      ? (lang === 'ar' ? scopeBranch.nameAr : scopeBranch.nameEn) || scopeBranch.nameAr || t.menuPage.selectedBranch
      : t.menuPage.selectedBranch
  const activeId = selected ?? categories?.[0]?.id ?? null
  const activeCategory = categories?.find((category) => category.id === activeId) ?? categories?.[0] ?? null
  const Chevron = t.dir === 'rtl' ? ChevronLeftIcon : ChevronRightIcon

  const all = categories?.map((category) => ({
    ...category,
    items: category.items.map((entry) =>
      created.find((item) => item.id === entry.id) ? { ...entry, ...created.find((item) => item.id === entry.id)! } : entry,
    ),
  })) ?? null

  const visibleCategory = all?.find((category) => category.id === activeCategory?.id) ?? all?.[0] ?? null

  const openForm = useCallback(
    async (item: MenuItem | null) => {
      setEditing({ item })
      if (choices) return
      try {
        setChoices(await loadItemChoices(api, lang))
      } catch {
        setChoices([])
        onToast(copy.loadError, 'error')
      }
    },
    [api, choices, copy.loadError, lang, onToast],
  )

  // One branch: the per-branch PATCH. Every branch: a single item PUT carrying the
  // item's own branchAvailabilities, because the PATCH endpoint only accepts
  // branches the item is linked to (the backend reports the rest as not found).
  const setAvailability = async (item: MenuItem, next: boolean) => {
    if (pending[item.id]) return
    // The public menu read does not return branchAvailabilities, so the linked
    // branches cannot be read up front. Active branches are the best list we have:
    // one PUT carries them all, and if the API rejects a branch the item is not
    // linked to, the fallback writes each branch on its own and counts what
    // really changed before saying anything.
    const linked = item.branchAvailabilities && item.branchAvailabilities.length > 0
      ? item.branchAvailabilities.map((entry) => entry.branchId)
      : branches.filter((branch) => branch.isActive).map((branch) => branch.id)
    if (!branchId && linked.length === 0) {
      onToast(t.menuPage.noLinkedBranches, 'error')
      return
    }
    setAllMenuFor(null)
    const name = itemName(item, lang)
    const previous = item.available
    const apply = (value: boolean) =>
      setCategories((current) =>
        current
          ? current.map((category) => ({
              ...category,
              items: category.items.map((entry) => (entry.id === item.id ? { ...entry, available: value } : entry)),
            }))
          : current,
      )

    setPending((current) => ({ ...current, [item.id]: true }))
    apply(next)

    let changed: number | null = null
    try {
      if (branchId) {
        await api.updateMenuItemAvailability(item.id, branchId, next)
      } else {
        const put = () => api.updateMenuItem(item.id, {
          categoryId: item.categoryId,
          nameAr: item.nameAr,
          nameEn: item.nameEn,
          basePrice: item.price,
          sortOrder: 0,
          imageKey: null,
          sizes: null,
          addOns: null,
          branchAvailabilities: linked.map((branchIdToSet) => ({ branchId: branchIdToSet, isAvailable: next })),
        })
        try {
          await put()
        } catch {
          // A branch the item is not linked to rejects the whole PUT (404). Write
          // each branch on its own and report only the branches that accepted it.
          const results = await Promise.allSettled(
            linked.map((target) => api.updateMenuItemAvailability(item.id, target, next)),
          )
          const accepted = results.filter((result) => result.status === 'fulfilled').length
          if (accepted === 0) throw new Error('none')
          changed = accepted
        }
      }
      const where = branchId
        ? t.menuPage.inBranch(branchLabel)
        : changed === null || changed === linked.length
          ? t.menuPage.inAllBranches
          : t.menuPage.inBranchCount(changed, linked.length)
      onToast(`${name} — ${next ? t.menuPage.available : t.menuPage.unavailable} ${where}`)
    } catch {
      apply(previous)
      onToast(branchId ? t.menuPage.toggleError : t.menuPage.allBranchesError, 'error')
    } finally {
      setPending((current) => {
        const updated = { ...current }
        delete updated[item.id]
        return updated
      })
    }
  }


  if (!canView) {
    return (
      <div>
        <PageHeading title={t.menuPage.pageTitle} subtitle={t.menuPage.previewNote} />
        <EmptyPanel text={copy.noAccess} />
      </div>
    )
  }

  return (
    <div>
      <PageHeading
        title={t.menuPage.pageTitle}
        subtitle={
          section === 'items' && all
            ? t.menuPage.subtitle(
                all.reduce((sum, category) => sum + category.items.length, 0),
                all.length,
                all.reduce((sum, category) => sum + category.items.filter((entry) => !entry.available).length, 0),
              )
            : undefined
        }
        action={
          section === 'items' && canEdit ? (
            <button
              type="button"
              onClick={() => void openForm(null)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            >
              <PlusIcon className="h-4 w-4" />
              {t.menuPage.addItem}
            </button>
          ) : undefined
        }
      />

      {section === 'items' && (
        <p className="mb-4 -mt-1 text-xs font-semibold text-ink-500">
          {branchId ? t.menuPage.availabilityBranchHint(branchLabel) : t.menuPage.availabilityAllHint}
        </p>
      )}

      <MenuSectionTabs
        lang={lang}
        permissions={permissions}
        currentPath={MENU_PATH_BY_SECTION[section]}
        onNavigate={(path) => {
          const next = MENU_SECTION_BY_PATH[path]
          if (next) onSectionChange(next)
        }}
        label={copy.menu.sections}
      />

      {section === 'items' && (
        <div>
          <p className="mb-4 rounded-xl border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-semibold text-gold-800">
            {t.menuPage.previewNote}
          </p>

          <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="dashboard-panel h-fit p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-stone-800">{t.menuPage.categories}</h2>
                <button
                  type="button"
                  onClick={() => onSectionChange('categories')}
                  aria-label={t.menuPage.addCategory}
                  title={t.menuPage.addCategory}
                  className="grid h-8 w-8 place-items-center rounded-lg text-stone-500 transition-colors hover:bg-cream-50 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  <UtensilsIcon className="h-4 w-4" />
                </button>
              </div>

              <ul className="flex flex-col gap-2">
                {all?.map((category) => {
                  const isActive = activeId === category.id
                  return (
                    <li key={category.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(category.id)}
                        aria-pressed={isActive}
                        className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 ${
                          isActive
                            ? 'border-brand-300 bg-brand-50/80 text-brand-700 shadow-sm'
                            : 'border-line bg-white text-ink-700 hover:border-line-strong hover:bg-cream-50'
                        }`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${isActive ? 'bg-brand-600 text-white' : 'bg-gold-50 text-gold-800'}`}>
                          <CategoryIcon categoryId={category.id} className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[13px] font-bold ${isActive ? 'text-brand-700' : 'text-ink-900'}`}>{categoryName(category, lang)}</span>
                          <span className="mt-0.5 block text-[11px] font-medium text-ink-500">
                            {category.count} {t.menuPage.item}
                          </span>
                        </span>
                        <Chevron className={`h-4 w-4 shrink-0 ${isActive ? 'text-brand-600' : 'text-ink-500/60'}`} />
                      </button>
                    </li>
                  )
                })}
              </ul>

              <button
                type="button"
                onClick={() => onSectionChange('categories')}
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 text-xs font-bold text-brand-600 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                {t.menuPage.addCategory}
              </button>
            </aside>

            <section className="min-w-0">
              {state === 'loading' && (
                <div role="status" aria-live="polite" className="dashboard-panel flex items-center gap-3 p-6 text-sm font-semibold text-stone-500">
                  <SpinnerIcon className="h-5 w-5 text-brand-600" />
                  {t.menuPage.loading}
                </div>
              )}

              {state === 'error' && (
                <div role="alert" className="dashboard-panel flex flex-wrap items-center justify-between gap-3 p-6 text-sm font-semibold text-error-700">
                  <span>{describeLoadError(loadFailure, lang)}</span>
                  <button
                    type="button"
                    onClick={() => setReloadKey((key) => key + 1)}
                    className="inline-flex min-h-10 items-center rounded-xl bg-brand-600 px-4 text-xs font-bold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                  >
                    {t.menuPage.retry}
                  </button>
                </div>
              )}

              {state === 'ready' && visibleCategory && (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {visibleCategory.items.map((item) => (
                    <li key={item.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-white shadow-card">
                      <div className="relative aspect-[4/3] shrink-0 overflow-hidden rounded-t-2xl bg-gold-50">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <span
                            className="absolute inset-0 grid place-items-center bg-gradient-to-br from-gold-50 via-cream-50 to-cream-100"
                            aria-hidden="true"
                          >
                            <BrandLogo size="lg" logoUrl={brand.logoUrl} name={brand.name} className="opacity-90" />
                          </span>
                        )}
                        {!item.available && (
                          <span className="absolute start-3 top-3 rounded-full bg-stone-600/90 px-2.5 py-1 text-[11px] font-bold text-white">
                            {t.menuPage.unavailable}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        {/* Fixed slots: every card reserves two lines for the name and one for the price,
                            so names of different lengths never shift the price or the footer. */}
                        <h3
                          title={itemName(item, lang)}
                          className="line-clamp-2 min-h-[3rem] break-words text-sm font-extrabold leading-6 text-stone-800"
                        >
                          {itemName(item, lang)}
                        </h3>
                        <p className="mt-1 min-h-5 text-sm font-extrabold tabular-nums text-brand-600">{formatOrderTotal(item.price, lang)}</p>

                        <div className="relative mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
                          <span className={`text-[11px] font-bold ${item.available ? 'text-mint-600' : 'text-stone-400'}`}>
                            {item.available ? t.menuPage.available : t.menuPage.unavailable}
                          </span>
                          {canToggleAvailability && branchId && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.available}
                              aria-label={itemName(item, lang)}
                              onClick={() => void setAvailability(item, !item.available)}
                              disabled={Boolean(pending[item.id])}
                              className={`relative h-6 w-11 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 disabled:opacity-60 ${item.available ? 'bg-mint-600' : 'bg-stone-300'}`}
                            >
                              <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all ${item.available ? 'start-6' : 'start-1'}`} />
                            </button>
                          )}
                          {canToggleAvailability && !branchId && (
                            <button
                              type="button"
                              onClick={() => setAllMenuFor((current) => (current === item.id ? null : item.id))}
                              aria-expanded={allMenuFor === item.id}
                              aria-label={`${t.menuPage.controlAll} — ${itemName(item, lang)}`}
                              disabled={Boolean(pending[item.id])}
                              className="min-h-9 rounded-xl border border-line bg-white px-2.5 text-[11px] font-bold text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 disabled:opacity-60"
                            >
                              {t.menuPage.controlAll}
                            </button>
                          )}
                        {canToggleAvailability && !branchId && allMenuFor === item.id && (
                            <div
                              role="group"
                              aria-label={t.menuPage.controlAll}
                              className="absolute bottom-full end-0 z-20 mb-2 flex w-52 flex-col gap-1.5 rounded-xl border border-line bg-white p-1.5 shadow-soft"
                            >
                              <button
                                type="button"
                                onClick={() => void setAvailability(item, true)}
                                className="min-h-9 rounded-lg bg-white px-2.5 text-[11px] font-bold text-mint-600 shadow-sm transition-colors hover:bg-mint-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                              >
                                {t.menuPage.makeAllAvailable}
                              </button>
                              <button
                                type="button"
                                onClick={() => void setAvailability(item, false)}
                                className="min-h-9 rounded-lg bg-white px-2.5 text-[11px] font-bold text-stone-600 shadow-sm transition-colors hover:bg-cream-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                              >
                                {t.menuPage.makeAllUnavailable}
                              </button>
                            </div>
                          )}
                        </div>



                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => void openForm(item)}
                            className={`${BTN_EDIT} mt-3 min-h-9 w-full px-3 text-xs`}
                          >
                            <EditIcon className="h-4 w-4" />
                            {t.menuPage.edit}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {state === 'ready' && visibleCategory && visibleCategory.items.length === 0 && (
                <p className="dashboard-panel p-6 text-center text-sm font-semibold text-stone-500">{t.menuPage.noItems}</p>
              )}
            </section>
          </div>
        </div>
      )}

      {section === 'categories' && (
        <CategoriesPage t={t} lang={lang} api={api} permissions={permissions} onToast={onToast} embedded />
      )}
      {section === 'addons' && (
        <AddOnsPage t={t} lang={lang} api={api} permissions={permissions} onToast={onToast} embedded />
      )}

      {editing && choices && (
        <ItemForm
          t={t}
          lang={lang}
          api={api}
          item={editing.item}
          choices={choices}
          uploadsEnabled={uploadsEnabled}
          onClose={() => setEditing(null)}
          onDone={(message, entry) => {
            setEditing(null)
            onToast(message)
            if (entry) setCreated((list) => [...list.filter((existing) => existing.id !== entry.id), entry])
            setReloadKey((key) => key + 1)
          }}
        />
      )}
    </div>
  )
}

export const MENU_SECTION_PATHS_LIST = MENU_SECTION_PATHS
