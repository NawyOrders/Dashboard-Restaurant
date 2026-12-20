import type { Api } from '../api'
import { BranchSelector } from '../branches/BranchSelector'
import { useOptionalBranchScope } from '../branches/BranchScopeProvider'
import { MENU_SECTION_PATHS, MenuSectionTabs } from '../components/MenuSectionTabs'
import type { Lang, T } from '../i18n'
import { manageCopy } from '../manage/text'
import AddOnsPage from './AddOnsPage'
import CategoriesPage from './CategoriesPage'
import MenuItemsPage from './MenuItemsPage'

export type MenuSection = 'items' | 'categories' | 'addons'

// One menu tab: the three sections live behind the same navigation entry and the
// branch picked at the top drives item availability for every one of them.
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

export function isMenuSection(value: string | null | undefined): value is MenuSection {
  return value === 'items' || value === 'categories' || value === 'addons'
}

export type MenuManagePageProps = {
  t: T
  lang: Lang
  api: Api
  permissions: readonly string[]
  uploadsEnabled: boolean
  onToast: (message: string, kind?: 'success' | 'error') => void
  section: MenuSection
  onSectionChange: (section: MenuSection) => void
}

export default function MenuManagePage({
  t,
  lang,
  api,
  permissions,
  uploadsEnabled,
  onToast,
  section,
  onSectionChange,
}: MenuManagePageProps) {
  const copy = manageCopy[lang]
  const scope = useOptionalBranchScope()
  const branchId = scope?.selectedBranchId ?? null

  return (
    <div>
      <BranchSelector lang={lang} />
      <p className="mb-4 -mt-1 text-xs font-semibold text-ink-500">{copy.menu.branchHint}</p>

      {!branchId && (
        <div role="group" aria-label={copy.menu.branchRequired} className="mb-4 rounded-2xl border border-gold-200 bg-gold-50/60 px-3.5 py-3">
          <p className="text-xs font-bold text-gold-800">{copy.menu.branchRequired}</p>
          {scope && scope.branches.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {scope.branches.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => scope.setSelected(entry.id)}
                className="min-h-9 rounded-xl border border-line bg-white px-3 text-xs font-bold text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
              >
                {(lang === 'ar' ? entry.nameAr : entry.nameEn) || entry.nameAr || entry.id}
              </button>
            ))}
          </div>
          )}
        </div>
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
        <MenuItemsPage
          t={t}
          lang={lang}
          api={api}
          permissions={permissions}
          uploadsEnabled={uploadsEnabled}
          onToast={onToast}
          branchId={branchId}
        />
      )}
      {section === 'categories' && (
        <CategoriesPage t={t} lang={lang} api={api} permissions={permissions} onToast={onToast} />
      )}
      {section === 'addons' && (
        <AddOnsPage t={t} lang={lang} api={api} permissions={permissions} onToast={onToast} />
      )}
    </div>
  )
}

// Exported for the route guard and the tests
export const MENU_SECTION_PATHS_LIST = MENU_SECTION_PATHS
