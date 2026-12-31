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

    render(<MenuPage t={t} lang="ar" api={api} onToast={onToast} />)

    expect(screen.getByText(t.menuPage.previewNote)).toBeInTheDocument()
    const toggle = await screen.findByRole('switch', { name: 'ريش غنم مشوية' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    await user.click(toggle)

    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', '00000000-0000-7000-8000-0000000000b1', true))
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'))
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.available}`)
  })
})

describe('menu page branch control', () => {
  it('does not repeat the branch selector and toggles against the primary branch', async () => {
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
    const user = userEvent.setup()

    render(<MenuPage t={t} lang="ar" api={api} onToast={vi.fn()} />)

    const toggle = await screen.findByRole('switch', { name: 'ريش غنم مشوية' })
    // The branch is picked in the dashboard header only; the page has no dropdown of its own.
    expect(screen.queryByRole('combobox')).toBeNull()

    await user.click(toggle)
    await waitFor(() => expect(update).toHaveBeenCalledWith('m1', primary.id, true))
  })
})
