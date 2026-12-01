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

function setup(permissions: readonly string[] = [PERMISSIONS.offersManage]) {
  const api = createMockApi({ latencyMs: 0 })
  vi.spyOn(api, 'listMenu').mockResolvedValue([
    {
      id: 'c1', nameAr: 'ق', nameEn: 'Cat', count: 1,
      items: [{
        id: ITEM, nameAr: 'لبنة', nameEn: 'Labneh', price: 0, available: true, imageUrl: null, categoryId: 'c1',
        sizes: [{ id: SIZE, nameAr: 'وسط', nameEn: 'Medium', price: 15, isDefault: true }],
      }],
    },
  ])
  const onToast = vi.fn()
  render(<DailyOffersPage t={t} lang="en" api={api} permissions={permissions} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

describe('daily offers screen', () => {
  it('shows no access without offers.manage', async () => {
    setup([PERMISSIONS.offersView])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: d.add })).toBeNull()
  })

  it('creates an offer with the chosen size, HH:mm times and notifyCustomers, then pauses it', async () => {
    const { api, user, onToast } = setup()
    const create = vi.spyOn(api, 'createDailyOffer')
    const toggle = vi.spyOn(api, 'setDailyOfferEnabled')
    await user.click(await screen.findByRole('button', { name: d.add }))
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
    await user.click(await screen.findByRole('button', { name: d.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(d.titleAr), 'ا')
    await user.type(within(dialog).getByLabelText(d.titleEn), 'A')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(d.invalid)).toBeInTheDocument()
  })

  it('refuses an empty form and shows the validation message', async () => {
    const { api, user } = setup()
    const create = vi.spyOn(api, 'createDailyOffer')
    await user.click(await screen.findByRole('button', { name: d.add }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(d.invalid)).toBeInTheDocument()
    expect(create).toHaveBeenCalledTimes(1)
  })
})
