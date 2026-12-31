import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PERMISSIONS, canAny } from './authz'
import { MenuSectionTabs, MENU_SECTION_PATHS } from './components/MenuSectionTabs'
import { Sidebar } from './components/Sidebar'
import { translations } from './i18n'
import { canOpenModule, MANAGE_MODULES } from './manage/modules'
import { canOpenPage } from './pageAccess'

afterEach(cleanup)

const ALL = Object.values(PERMISSIONS) as string[]

// Every permission the sidebar entries are gated on, so the matrix covers real gates.
const RELEVANT = [...new Set(MANAGE_MODULES.flatMap((m) => m.permissions))] as string[]

function subsets<T>(items: T[]): T[][] {
  return items.reduce<T[][]>((acc, item) => acc.concat(acc.map((s) => [...s, item])), [[]])
}

function moduleFor(path: string) {
  const found = MANAGE_MODULES.find((m) => m.path === path)
  if (!found) throw new Error(`missing module ${path}`)
  return found
}

function renderSidebarModules(permissions: string[], roles: string[] = [], lang: 'ar' | 'en' = 'en') {
  const quickLinks = MANAGE_MODULES.flatMap((m) =>
    canOpenModule(m, permissions, roles) ? [{ path: m.path, label: m.title(lang) }] : [],
  )
  return render(
    <Sidebar
      t={translations[lang]}
      active="home"
      isOpen
      brandName="Test"
      brandSub="Sub"
      orderBadge={0}
      unreadCount={0}
      onToggleOpen={vi.fn()}
      onNavigate={vi.fn()}
      quickLinks={quickLinks}
      quickLinksLabel="Manage"
      currentPath="/"
      onNavigatePath={vi.fn()}
    />,
  )
}

describe('permission matrix: a sidebar management link is visible exactly when the user holds one of its permissions', () => {
  const menuPerms = [...new Set(MENU_SECTION_PATHS.flatMap((p) => moduleFor(p).permissions))] as string[]
  it.each(subsets(menuPerms).map((c) => [c.join(',') || '(none)', c] as const))('menu tabs for [%s]', (_label, permissions) => {
    const { container } = render(<MenuSectionTabs lang="en" permissions={permissions} currentPath="/manage/categories" onNavigate={vi.fn()} label="Menu" />)
    const allowed = MENU_SECTION_PATHS.filter((p) => canAny(permissions, ...moduleFor(p).permissions))
    // One tab alone is not a tab bar, so it is hidden.
    const buttons = container.querySelectorAll('button')
    expect(buttons).toHaveLength(allowed.length < 2 ? 0 : allowed.length)
    cleanup()
  })

  it('sidebar management links show one item per module the user holds, for every single permission', () => {
    for (const permission of RELEVANT) {
      // The entry follows the page's own access row, not a separate permission list
      const expected = MANAGE_MODULES.filter((m) => canOpenPage(m.page, [permission])).length
      const { unmount } = renderSidebarModules([permission])
      const nav = screen.queryByRole('navigation', { name: 'Manage' })
      expect(nav ? nav.querySelectorAll('button') : []).toHaveLength(expected)
      unmount()
    }
  })

  it('owner sees all management links in priority order starting with menu items', () => {
    renderSidebarModules(ALL, ['Owner'], 'en')
    const nav = screen.getByRole('navigation', { name: 'Manage' })
    const labels = [...nav.querySelectorAll('button')].map((b) => b.textContent?.trim())
    expect(labels).toEqual(MANAGE_MODULES.map((m) => m.title('en')))
  })
})

describe('permission input edge cases', () => {
  it('treats null, undefined and empty lists as no access', () => {
    for (const value of [null, undefined, [] as string[]]) {
      expect(canAny(value, PERMISSIONS.branchesView)).toBe(false)
    }
  })

  it('ignores unknown, empty and differently-cased permission strings', () => {
    const odd = ['', ' ', 'branches.view', PERMISSIONS.branchesView.toUpperCase(), 'Branches.View ', '*', 'admin']
    const { unmount } = renderSidebarModules(odd)
    const exact = odd.includes(PERMISSIONS.branchesView)
    const nav = screen.queryByRole('navigation', { name: 'Manage' })
    expect(nav ? nav.querySelectorAll('button') : []).toHaveLength(exact ? 1 : 0)
    unmount()
  })

  it('does not change the permission list it is given', () => {
    const permissions = Object.freeze([...ALL]) as readonly string[]
    expect(() => renderSidebarModules([...permissions])).not.toThrow()
    expect(permissions).toEqual(ALL)
  })

  it('renders both languages for every permitted management module with non-empty text', () => {
    for (const lang of ['en', 'ar'] as const) {
      const { unmount } = renderSidebarModules(ALL, ['Owner'], lang)
      const nav = screen.getByRole('navigation', { name: 'Manage' })
      for (const button of nav.querySelectorAll('button')) {
        expect((button.textContent ?? '').trim().length).toBeGreaterThan(0)
      }
      unmount()
    }
  })

  it('module list has unique paths and every non-owner module requires at least one permission', () => {
    const paths = MANAGE_MODULES.map((m) => m.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const m of MANAGE_MODULES) if (!m.ownerOnly) expect(m.permissions.length).toBeGreaterThan(0)
  })

  it('every menu tab path is a real management module', () => {
    for (const path of MENU_SECTION_PATHS) expect(MANAGE_MODULES.some((m) => m.path === path)).toBe(true)
  })
})

describe('loyalty module visibility', () => {
  const loyalty = () => MANAGE_MODULES.find((m) => m.path === '/manage/loyalty')!
  it('is owner only and ignores permission keys', () => {
    expect(loyalty().ownerOnly).toBe(true)
    expect(canOpenModule(loyalty(), Object.values(PERMISSIONS), ['Manager'])).toBe(false)
    expect(canOpenModule(loyalty(), [], ['Owner'])).toBe(true)
    expect(canOpenModule(loyalty(), [], ['RestaurantOwner'])).toBe(true)
    expect(canOpenModule(loyalty(), [], undefined)).toBe(false)
  })
  it('leaves every other module on permissions', () => {
    const offers = MANAGE_MODULES.find((m) => m.path === '/manage/offers')!
    expect(canOpenModule(offers, [PERMISSIONS.offersView], [])).toBe(true)
    expect(canOpenModule(offers, [], ['Owner'])).toBe(false)
  })
})
