import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import MenuPage from './MenuPage'

// A dashboard scoped to one branch: the page must write that branch only.
vi.mock('../branches/BranchScopeProvider', () => ({
  useOptionalBranchScope: () => ({ selectedBranchId: '00000000-0000-7000-8000-0000000000b1', allowedBranchIds: null, branches: [{ id: '00000000-0000-7000-8000-0000000000b1', nameAr: 'الفرع الرئيسي', nameEn: 'Main Branch' }] }),
}))

describe('menu page with one branch in scope', () => {
  it('keeps the switch and writes only the selected branch', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const update = vi.spyOn(api, 'updateMenuItemAvailability')
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(
      <MenuPage
        t={t}
        lang="ar"
        api={api}
        permissions={['menu.view', 'menu.edit', 'menu.availability']}
        uploadsEnabled={false}
        section="items"
        onSectionChange={vi.fn()}
        onToast={onToast}
      />,
    )

    expect(screen.getByText(t.menuPage.availabilityBranchHint('الفرع الرئيسي'))).toBeInTheDocument()
    const toggle = await screen.findByRole('switch', { name: 'ريش غنم مشوية' })
    await user.click(toggle)

    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', '00000000-0000-7000-8000-0000000000b1', true))
    expect(update).toHaveBeenCalledTimes(1)
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.available} ${t.menuPage.inBranch('الفرع الرئيسي')}`)
  })
})
