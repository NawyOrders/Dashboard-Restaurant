import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { ApiError } from '../api/types'
import { PERMISSIONS } from '../authz'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import OffersPage, { offerItemId } from './OffersPage'

const t = translations.en
const o = manageCopy.en.offers
const ALL = [PERMISSIONS.offersView, PERMISSIONS.offersManage]

function setup(permissions: readonly string[] = ALL, prepare?: (api: ReturnType<typeof createMockApi>) => void, uploadsEnabled = false) {
  const api = createMockApi({ latencyMs: 0 })
  prepare?.(api)
  const onToast = vi.fn()
  render(<OffersPage t={t} lang="en" api={api} permissions={permissions} uploadsEnabled={uploadsEnabled} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

describe('offers screen', () => {
  it('maps preview menu ids to UUIDs and keeps real UUIDs', () => {
    expect(offerItemId('m1')).toMatch(/^00000000-0000-7000-8000-[0-9a-f]{12}$/)
    expect(offerItemId('0193a8b1-0000-7000-8000-000000000022')).toBe('0193a8b1-0000-7000-8000-000000000022')
  })

  it('shows no access without offers permissions', async () => {
    setup([PERMISSIONS.menuView])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
  })

  it('hides write controls for view-only users', async () => {
    setup([PERMISSIONS.offersView])
    expect(await screen.findByText(o.empty)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: o.add })).toBeNull()
  })

  it('requires an image, then creates an offer and toggles it', async () => {
    const { api, user, onToast } = setup()
    const create = vi.spyOn(api, 'createOffer')
    await user.click(await screen.findByRole('button', { name: o.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(o.titleAr), 'عرض')
    await user.type(within(dialog).getByLabelText(o.titleEn), 'Deal')
    await user.type(within(dialog).getByLabelText(o.price), '90')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    expect(await within(dialog).findByText(o.imageRequired)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    const file = new File(['x'], 'a.png', { type: 'image/png' })
    await user.upload(within(dialog).getByLabelText(o.image), file)
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create.mock.calls[0][0]).toMatchObject({ kind: 'SingleItem', titleEn: 'Deal', offerPrice: 90, imageSource: 'ManualUpload' })
    expect(await screen.findByText('Deal')).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(manageCopy.en.saved)

    const setStatus = vi.spyOn(api, 'setOfferStatus')
    await user.click(screen.getByRole('switch', { name: new RegExp(o.active) }))
    await waitFor(() => expect(setStatus).toHaveBeenCalledWith(expect.any(String), { isActive: false }))
  })

  it('names the price rule before sending a request that would fail', async () => {
    const { api, user } = setup()
    await user.click(await screen.findByRole('button', { name: o.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(o.titleAr), 'ع')
    await user.type(within(dialog).getByLabelText(o.titleEn), 'E')
    await user.type(within(dialog).getByLabelText(o.price), '5000')
    await user.upload(within(dialog).getByLabelText(o.image), new File(['x'], 'a.png', { type: 'image/png' }))
    const create = vi.spyOn(api, 'createOffer')
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    const priceRule = o.priceTooHigh.split('{original}')[0].trim()
    expect(await within(dialog).findByText((content) => content.startsWith(priceRule))).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it("names the field the API rejected instead of one generic failure", async () => {
    const { api, user } = setup()
    vi.spyOn(api, 'createOffer').mockRejectedValue(
      new ApiError('validation', { 'Offer.OfferPriceMustBeLessThanOriginal': 'Offer sale price must be greater than 0 and strictly less than the original price.' }),
    )
    await user.click(await screen.findByRole('button', { name: o.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(o.titleAr), 'ع')
    await user.type(within(dialog).getByLabelText(o.titleEn), 'E')
    await user.type(within(dialog).getByLabelText(o.price), '10')
    await user.upload(within(dialog).getByLabelText(o.image), new File(['x'], 'a.png', { type: 'image/png' }))
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    const priceRule = o.priceTooHigh.split('{original}')[0].trim()
    expect(await within(dialog).findByText((content) => content.startsWith(priceRule))).toBeInTheDocument()
  })

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: o.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(o.titleAr), 'ع')
    await user.type(within(dialog).getByLabelText(o.titleEn), 'E')
    await user.type(within(dialog).getByLabelText(o.price), '10')
    await user.upload(within(dialog).getByLabelText(o.image), new File(['x'], 'a.png', { type: 'image/png' }))
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    return dialog
  }

  it('says the image upload failed when the upload step is what failed', async () => {
    const { api, user } = setup()
    vi.spyOn(api, 'createOfferImageUploadUrl').mockRejectedValue(new ApiError('service'))
    const create = vi.spyOn(api, 'createOffer')
    const dialog = await fillAndSubmit(user)
    expect(await within(dialog).findByText(new RegExp(`^${o.uploadError} \\(server: service\\)$`))).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('says there is no permission when the API answers forbidden', async () => {
    const { api, user } = setup()
    vi.spyOn(api, 'createOffer').mockRejectedValue(new ApiError('forbidden'))
    const dialog = await fillAndSubmit(user)
    expect(await within(dialog).findByText(manageCopy.en.noAccess)).toBeInTheDocument()
  })

  it('shows what the server said when the failure is not a known field', async () => {
    const { api, user } = setup()
    vi.spyOn(api, 'createOffer').mockRejectedValue(new ApiError('validation', { 'Offer.ItemNotAvailable': 'Item is not available.' }))
    const dialog = await fillAndSubmit(user)
    expect(await within(dialog).findByText(new RegExp(`${manageCopy.en.saveError.slice(0, 20)}.*Offer\\.ItemNotAvailable: Item is not available`))).toBeInTheDocument()
  })

  it('offers each size of a sized item and sends the chosen size', async () => {
    const sizeId = '11111111-1111-7111-8111-111111111111'
    const itemId = '22222222-2222-7222-8222-222222222222'
    const { api, user } = setup(ALL, (made) => vi.spyOn(made, 'listMenu').mockResolvedValue([
      {
        id: 'c1', nameAr: 'ق', nameEn: 'Cat', count: 1,
        items: [{
          id: itemId, nameAr: 'لبنة', nameEn: 'Labneh', price: 0, available: true, imageUrl: null, categoryId: 'c1',
          sizes: [{ id: sizeId, nameAr: 'وسط', nameEn: 'Medium', price: 15, isDefault: true }],
        }],
      },
    ]))
    const create = vi.spyOn(api, 'createOffer')
    await user.click(await screen.findByRole('button', { name: o.add }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('option', { name: 'Labneh - Medium (15)' })).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(o.titleAr), 'ع')
    await user.type(within(dialog).getByLabelText(o.titleEn), 'E')
    await user.type(within(dialog).getByLabelText(o.price), '10')
    await user.upload(within(dialog).getByLabelText(o.image), new File(['x'], 'a.png', { type: 'image/png' }))
    await user.click(within(dialog).getByRole('button', { name: manageCopy.en.save }))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
    expect(create.mock.calls[0][0].items).toEqual([{ menuItemId: itemId, itemSizeId: sizeId, quantity: 1 }])
  })

  it('does not send an offer on an item with no price', async () => {
    const { api, user } = setup(ALL, (made) => vi.spyOn(made, 'listMenu').mockResolvedValue([
      { id: 'c1', nameAr: 'ق', nameEn: 'Cat', count: 1, items: [{ id: '22222222-2222-7222-8222-222222222222', nameAr: 'لبنة', nameEn: 'Labneh', price: 0, available: true, imageUrl: null, categoryId: 'c1' }] },
    ]))
    const create = vi.spyOn(api, 'createOffer')
    const dialog = await fillAndSubmit(user)
    expect(await within(dialog).findByText(o.noPrice)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('names the storage status when the file upload to storage is refused', async () => {
    const { api, user } = setup(ALL, undefined, true)
    vi.spyOn(api, 'createOfferImageUploadUrl').mockResolvedValue({ uploadUrl: 'https://storage.example/put', objectKey: 'k', expiresAtUtc: '2030-01-01T00:00:00Z', contentType: 'image/png', maximumSizeBytes: 5242880 } as never)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))
    const create = vi.spyOn(api, 'createOffer')
    const dialog = await fillAndSubmit(user)
    expect(await within(dialog).findByText(`${o.uploadError} (storage: HTTP 403)`)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
  describe('broadcast campaign', () => {
    const active = {
      id: '0196d0f4-9900-7000-8000-000000009900', kind: 'SingleItem', status: 'Active', titleAr: 'ع', titleEn: 'Live deal',
      descriptionAr: null, descriptionEn: null, imageKey: 'k', imageUrl: null, imageSource: 'ManualUpload',
      originalPrice: 100, offerPrice: 80, savedAmount: 20, discountPercentage: 20,
      startsAtUtc: '2026-01-01T00:00:00Z', endsAtUtc: '2030-01-01T00:00:00Z', isActive: true, branchIds: null, items: [],
      createdAtUtc: null, modifiedAtUtc: null,
    }
    const withActive = (made: ReturnType<typeof createMockApi>) =>
      vi.spyOn(made, 'listOffers').mockResolvedValue({ items: [active], pageNumber: 1, pageSize: 100, totalCount: 1, totalPages: 1 } as never)

    it('needs two clicks, so a stray tap never fires a campaign', async () => {
      const { api, user, onToast } = setup(ALL, withActive)
      const send = vi.spyOn(api, 'broadcastOfferCampaign').mockResolvedValue({ offerId: active.id, deduplicationKey: 'k', isDeferredForQuietHours: false, scheduledForUtc: '2026-12-01T19:12:00Z' })
      const button = await screen.findByRole('button', { name: o.broadcast })
      await user.click(button)
      expect(send).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: o.broadcastConfirm }))
      await waitFor(() => expect(send).toHaveBeenCalledWith(active.id))
      expect(onToast).toHaveBeenCalledWith(o.broadcastQueued)
    })

    it('says the campaign is scheduled when quiet hours defer it', async () => {
      const { api, user, onToast } = setup(ALL, withActive)
      vi.spyOn(api, 'broadcastOfferCampaign').mockResolvedValue({ offerId: active.id, deduplicationKey: 'k', isDeferredForQuietHours: true, scheduledForUtc: '2026-12-02T07:00:00Z' })
      await user.click(await screen.findByRole('button', { name: o.broadcast }))
      await user.click(screen.getByRole('button', { name: o.broadcastConfirm }))
      await waitFor(() => expect(onToast).toHaveBeenCalledWith(o.broadcastScheduled))
    })

    it.each([
      ['the 24h cooldown (409)', 'conflict', o.broadcastCooldown],
      ['the not-active guard (422)', 'validation', o.broadcastNotActive],
      ['any other failure', 'service', manageCopy.en.saveError],
    ] as const)('maps %s to its own message', async (_label, code, message) => {
      const { api, user, onToast } = setup(ALL, withActive)
      vi.spyOn(api, 'broadcastOfferCampaign').mockRejectedValue(new ApiError(code))
      await user.click(await screen.findByRole('button', { name: o.broadcast }))
      await user.click(screen.getByRole('button', { name: o.broadcastConfirm }))
      // A failed broadcast is an error toast, not a success one
      await waitFor(() => expect(onToast).toHaveBeenCalledWith(message, 'error'))
    })

    it('hides the broadcast button from view-only users', async () => {
      setup([PERMISSIONS.offersView], withActive)
      expect(await screen.findByText('Live deal')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: o.broadcast })).toBeNull()
    })
  })
})
