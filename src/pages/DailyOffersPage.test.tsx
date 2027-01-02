import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { ApiError } from '../api/types'
import { PERMISSIONS } from '../authz'
import { translations } from '../i18n'
import { dailyOffersCopy } from '../manage/dailyOffersText'
import { manageCopy } from '../manage/text'
import DailyOffersPage from './DailyOffersPage'

const t = translations.en
const d = dailyOffersCopy.en
const ITEM = '22222222-2222-7222-8222-222222222222'
const SIZE = '11111111-1111-7111-8111-111111111111'

// One category with one item that has a size, so every choice is reachable
function stubMenu(api: ReturnType<typeof createMockApi>) {
  vi.spyOn(api, 'listMenu').mockResolvedValue([
    {
      id: 'c1', nameAr: 'ق', nameEn: 'Cat', count: 1,
      items: [{
        id: ITEM, nameAr: 'لبنة', nameEn: 'Labneh', price: 0, available: true, imageUrl: null, categoryId: 'c1',
        sizes: [{ id: SIZE, nameAr: 'وسط', nameEn: 'Medium', price: 15, isDefault: true }],
      }],
    },
  ])
}

function setup(permissions: readonly string[] = [PERMISSIONS.offersManage]) {
  const api = createMockApi({ latencyMs: 0 })
  stubMenu(api)
  const onToast = vi.fn()
  render(<DailyOffersPage t={t} lang="en" api={api} permissions={permissions} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

// The page loads the list before it lets anyone add one
async function addButton() {
  const button = await screen.findByRole('button', { name: d.add })
  await waitFor(() => expect(button).toBeEnabled())
  return button
}

const OFFER_INPUT = {
  titleAr: 'هابي', titleEn: 'Happy', descriptionAr: null, descriptionEn: null,
  dailyStartTime: '16:00', dailyEndTime: '18:00',
  startsAtUtc: '2027-01-01T00:00:00.000Z', endsAtUtc: '2027-02-01T00:00:00.000Z',
  discountType: 'Percentage' as const, discountValue: 20,
  items: [{ menuItemId: ITEM, itemSizeId: SIZE, overridePrice: null }],
  isEnabled: true, notifyCustomers: false,
}

describe('daily offers screen', () => {
  it('shows the empty state when the backend has no daily offer', async () => {
    setup()
    expect(await screen.findByText(d.empty)).toBeInTheDocument()
  })

  it('reads the offers the backend already has, with their live status', async () => {
    const api = createMockApi({ latencyMs: 0 })
    await api.createDailyOffer(OFFER_INPUT)
    render(<DailyOffersPage t={t} lang="en" api={api} permissions={[PERMISSIONS.offersManage]} onToast={() => {}} />)
    expect(await screen.findByText('Happy')).toBeInTheDocument()
    expect(screen.getByText(d.window('16:00', '18:00'))).toBeInTheDocument()
    expect(screen.queryByText(d.empty)).toBeNull()
  })

  it('saves the items of an existing daily offer', async () => {
    const api = createMockApi({ latencyMs: 0 })
    stubMenu(api)
    const seeded = await api.createDailyOffer(OFFER_INPUT)
    const saveItems = vi.spyOn(api, 'setDailyOfferItems')
    const user = userEvent.setup()
    render(<DailyOffersPage t={t} lang="en" api={api} permissions={[PERMISSIONS.offersManage]} onToast={() => {}} />)
    await screen.findByText('Happy')
    await user.click(screen.getByRole('button', { name: d.editItems }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: d.saveItems }))
    await waitFor(() => expect(saveItems).toHaveBeenCalledTimes(1))
    expect(saveItems.mock.calls[0][0]).toBe(seeded.id)
    expect(saveItems.mock.calls[0][1]).toEqual([{ menuItemId: ITEM, itemSizeId: SIZE, overridePrice: null }])
  })

  it('says why the list could not load and loads it again on retry', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const list = vi.spyOn(api, 'listDailyOffers').mockRejectedValueOnce(new ApiError('service'))
    const user = userEvent.setup()
    render(<DailyOffersPage t={t} lang="en" api={api} permissions={[PERMISSIONS.offersManage]} onToast={() => {}} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: manageCopy.en.retry }))
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThanOrEqual(2))
    expect(await screen.findByText(d.empty)).toBeInTheDocument()
  })

  it('shows no access without offers.manage', async () => {
    setup([PERMISSIONS.offersView])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: d.add })).toBeNull()
  })

  it('creates an offer with the chosen size, HH:mm times and notifyCustomers, then pauses it', async () => {
    const { api, user, onToast } = setup()
    const create = vi.spyOn(api, 'createDailyOffer')
    const toggle = vi.spyOn(api, 'setDailyOfferEnabled')
    await user.click(await addButton())
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(d.titleAr), 'هابي')
    await user.type(within(dialog).getByLabelText(d.titleEn), 'Happy')
    await user.click(within(dialog).getByRole('switch', { name: d.notifyCustomers }))
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create.mock.calls[0][0]).toMatchObject({
      titleEn: 'Happy',
      dailyStartTime: '16:00',
      dailyEndTime: '18:00',
      discountType: 'Percentage',
      discountValue: 20,
      isEnabled: true,
      notifyCustomers: true,
      items: [{ menuItemId: ITEM, itemSizeId: SIZE, overridePrice: null }],
    })
    expect(await screen.findByText('Happy')).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(d.created)

    await user.click(screen.getByRole('switch', { name: `${d.enabled}: Happy` }))
    await waitFor(() => expect(toggle).toHaveBeenCalledWith(expect.any(String), false))
    expect(await screen.findByText(d.statuses.Disabled)).toBeInTheDocument()
  })

  it('keeps the form open and explains a validation failure', async () => {
    const { api, user } = setup()
    vi.spyOn(api, 'createDailyOffer').mockRejectedValue(new ApiError('validation'))
    await user.click(await addButton())
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(d.titleAr), 'ا')
    await user.type(within(dialog).getByLabelText(d.titleEn), 'A')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(d.invalid)).toBeInTheDocument()
  })

  it('refuses an empty form and shows the validation message', async () => {
    const { api, user } = setup()
    const create = vi.spyOn(api, 'createDailyOffer')
    await user.click(await addButton())
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(d.invalid)).toBeInTheDocument()
    expect(create).toHaveBeenCalledTimes(1)
  })
})
