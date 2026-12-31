import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import MenuPage from './MenuPage'

describe('menu management', () => {
  it('optimistically toggles item availability through the API', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const update = vi.spyOn(api, 'updateMenuItemAvailability')
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(<MenuPage
      t={t}
      lang="ar"
      api={api}
      permissions={['menu.view', 'menu.edit', 'menu.availability']}
      uploadsEnabled={false}
      section="items"
      onSectionChange={vi.fn()}
      onToast={onToast}
    />)

    expect(screen.getByText(t.menuPage.previewNote)).toBeInTheDocument()
    // With every branch in scope the card offers the all-branches control, not a switch
    expect(screen.queryByRole('switch', { name: 'ريش غنم مشوية' })).toBeNull()
    const control = await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` })
    await user.click(control)
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllAvailable }))

    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', '00000000-0000-7000-8000-0000000000b1', true))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.available} ${t.menuPage.inAllBranches}`)
  })
})

describe('menu page branch control', () => {
  it('forces the state on every branch when all branches are in scope', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const firstPage = await api.listBranches({ pageSize: 100 })
    const primary = firstPage.items[0]
    vi.spyOn(api, 'listBranches').mockResolvedValue({
      ...firstPage,
      items: [primary, { ...primary, id: '00000000-0000-7000-8000-0000000000b2', nameAr: 'فرع ثانٍ', isPrimary: false, sortOrder: 1 }],
      totalCount: 2,
    })
    const update = vi.spyOn(api, 'updateMenuItemAvailability')
    const onToast = vi.fn()
    const user = userEvent.setup()

    render(<MenuPage
      t={t}
      lang="ar"
      api={api}
      permissions={['menu.view', 'menu.edit', 'menu.availability']}
      uploadsEnabled={false}
      section="items"
      onSectionChange={vi.fn()}
      onToast={onToast}
    />)

    // The branch is picked in the dashboard header only; the page has no dropdown of its own.
    expect(screen.queryByRole('combobox')).toBeNull()

    await user.click(await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` }))
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable }))

    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', primary.id, false))
    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', '00000000-0000-7000-8000-0000000000b2', false))
    expect(update).toHaveBeenCalledTimes(2)
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.unavailable} ${t.menuPage.inAllBranches}`)
  })
})
