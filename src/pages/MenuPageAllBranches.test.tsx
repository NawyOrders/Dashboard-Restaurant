import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from '../api'
import { ApiError } from '../api/types'
import { translations } from '../i18n'
import MenuPage from './MenuPage'

const BRANCH_A = '00000000-0000-4000-8000-0000000000b1'
const BRANCH_B = '00000000-0000-4000-8000-0000000000b2'
const BRANCH_NOT_LINKED = '00000000-0000-4000-8000-0000000000b3'

// The item only carries availability for the branches it is linked to.
function stubApi(updateMenuItem: (id: string, input: unknown) => Promise<never> | Promise<unknown>) {
  const categories = [
    {
      id: 'c1',
      nameAr: 'المشويات',
      nameEn: 'Grills',
      count: 1,
      items: [
        {
          id: 'i1',
          nameAr: 'ريش غنم مشوية',
          nameEn: 'Grilled Lamb Chops',
          price: 250,
          available: true,
          imageUrl: null,
          categoryId: 'c1',
          branchAvailabilities: [
            { branchId: BRANCH_A, isAvailable: true },
            { branchId: BRANCH_B, isAvailable: false },
          ],
        },
      ],
    },
  ]
  return {
    listMenu: vi.fn(async () => categories),
    listBranches: vi.fn(async () => ({ items: [], totalCount: 0, page: 1, pageSize: 100, totalPages: 0, hasPreviousPage: false, hasNextPage: false })),
    updateMenuItemAvailability: vi.fn(async () => {}),
    updateMenuItem: vi.fn(updateMenuItem),
  } as unknown as Api & {
    updateMenuItem: ReturnType<typeof vi.fn>
    updateMenuItemAvailability: ReturnType<typeof vi.fn>
  }
}

function renderPage(api: Api, onToast: (message: string, kind?: 'success' | 'error') => void) {
  return render(
    <MenuPage
      t={translations.ar}
      lang="ar"
      api={api}
      permissions={['menu.view', 'menu.edit', 'menu.availability']}
      uploadsEnabled={false}
      section="items"
      onSectionChange={vi.fn()}
      onToast={onToast}
    />,
  )
}

describe('all-branches availability', () => {
  it('sends one item PUT for the branches the item is linked to, and no per-branch PATCH', async () => {
    const t = translations.ar
    const api = stubApi(async () => ({ id: 'i1' }) as never)
    const onToast = vi.fn()
    const user = userEvent.setup()
    renderPage(api, onToast)

    await user.click(await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` }))
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable }))

    await waitFor(() => expect(api.updateMenuItem).toHaveBeenCalledTimes(1))
    expect(api.updateMenuItemAvailability).not.toHaveBeenCalled()
    expect(api.updateMenuItem.mock.calls[0][0]).toBe('i1')
    expect(api.updateMenuItem.mock.calls[0][1]).toMatchObject({
      categoryId: 'c1',
      nameAr: 'ريش غنم مشوية',
      basePrice: 250,
      imageKey: null,
      sizes: null,
      addOns: null,
      branchAvailabilities: [
        { branchId: BRANCH_A, isAvailable: false },
        { branchId: BRANCH_B, isAvailable: false },
      ],
    })
    // The global branch list is not used: a branch the item is not linked to is never sent
    expect(JSON.stringify(api.updateMenuItem.mock.calls[0][1])).not.toContain(BRANCH_NOT_LINKED)
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.unavailable} ${t.menuPage.inAllBranches}`)
  })

  it('falls back to per-branch writes when the PUT is rejected, and counts what changed', async () => {
    const t = translations.ar
    const api = stubApi(async () => { throw new ApiError('notFound') })
    const onToast = vi.fn()
    const user = userEvent.setup()
    renderPage(api, onToast)

    await user.click(await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` }))
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable }))

    await waitFor(() => expect(api.updateMenuItemAvailability).toHaveBeenCalledTimes(2))
    expect(api.updateMenuItemAvailability).toHaveBeenCalledWith('i1', BRANCH_A, false)
    expect(api.updateMenuItemAvailability).toHaveBeenCalledWith('i1', BRANCH_B, false)
    expect(onToast).toHaveBeenCalledWith(`ريش غنم مشوية — ${t.menuPage.unavailable} ${t.menuPage.inAllBranches}`)
  })

  it('reports a failure and leaves the card as it was when every write fails', async () => {
    const t = translations.ar
    const api = stubApi(async () => { throw new ApiError('notFound') })
    api.updateMenuItemAvailability.mockRejectedValue(new ApiError('notFound'))
    const onToast = vi.fn()
    const user = userEvent.setup()
    renderPage(api, onToast)

    const card = (await screen.findByText('ريش غنم مشوية')).closest('li') as HTMLElement
    expect(card.textContent).toContain(t.menuPage.available)

    await user.click(screen.getByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` }))
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllUnavailable }))

    await waitFor(() => expect(onToast).toHaveBeenCalledWith(t.menuPage.allBranchesError, 'error'))
    expect(onToast).not.toHaveBeenCalledWith(expect.stringContaining(t.menuPage.inAllBranches))
    expect(card.textContent).toContain(t.menuPage.available)
    expect(card.textContent).not.toContain(t.menuPage.unavailable)
  })

  it('falls back to the loaded branch list when the item carries no branchAvailabilities', async () => {
    const t = translations.ar
    const api = stubApi(async () => ({ id: 'i1' }) as never)
    const listMenu = api.listMenu as unknown as { mockResolvedValueOnce: (value: unknown) => void }
    listMenu.mockResolvedValueOnce([
      { id: 'c1', nameAr: 'المشويات', nameEn: 'Grills', count: 1, items: [{ id: 'i1', nameAr: 'ريش غنم مشوية', nameEn: 'Grilled Lamb Chops', price: 250, available: true, imageUrl: null, categoryId: 'c1' }] },
    ])
    const listBranches = api.listBranches as unknown as { mockResolvedValueOnce: (value: unknown) => void }
    listBranches.mockResolvedValueOnce({
      items: [{ id: BRANCH_A, nameAr: 'فرع أ', nameEn: 'A', address: '', latitude: 0, longitude: 0, phone: null, status: 'Open', isActive: true, isPrimary: true, sortOrder: 0, workingHours: [] }],
      totalCount: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    })
    const onToast = vi.fn()
    const user = userEvent.setup()
    renderPage(api, onToast)

    await user.click(await screen.findByRole('button', { name: `${t.menuPage.controlAll} — ريش غنم مشوية` }))
    await user.click(screen.getByRole('button', { name: t.menuPage.makeAllAvailable }))

    await waitFor(() => expect(api.updateMenuItem).toHaveBeenCalledTimes(1))
    expect(api.updateMenuItem.mock.calls[0][1]).toMatchObject({
      branchAvailabilities: [{ branchId: BRANCH_A, isAvailable: true }],
    })
    expect(api.updateMenuItemAvailability).not.toHaveBeenCalled()
  })
})
