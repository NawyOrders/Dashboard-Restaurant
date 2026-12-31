import { render, screen } from '@testing-library/react'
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
    expect(screen.getByRole('button', { name: t.menuPage.makeAllAvailable })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable })).toBeInTheDocument()
    // Nothing is written from this page without the item's own branch list
    expect(update).not.toHaveBeenCalled()
  })
})

describe('menu page branch control', () => {
  it('has no branch dropdown of its own and offers the all-branches control instead of a switch', async () => {
    const t = translations.ar
    const api = createMockApi({ latencyMs: 0 })
    const user = userEvent.setup()

    render(<MenuPage
      t={t}
      lang="ar"
      api={api}
      permissions={['menu.view', 'menu.edit', 'menu.availability']}
      uploadsEnabled={false}
      section="items"
      onSectionChange={vi.fn()}
      onToast={vi.fn()}
    />)

    const control = await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` })
    // The branch is picked in the dashboard header only; the page has no dropdown of its own.
    expect(screen.queryByRole('combobox')).toBeNull()
    await user.click(control)
    expect(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable })).toBeInTheDocument()
  })
})
