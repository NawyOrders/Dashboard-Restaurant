import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../api/mockApi'
import { PERMISSIONS } from '../authz'
import { translations } from '../i18n'
import { manageCopy } from '../manage/text'
import CouponsPage from './CouponsPage'

const t = translations.en
const o = manageCopy.en.coupons

function setup(permissions: readonly string[] = [PERMISSIONS.offersManage]) {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  render(<CouponsPage t={t} lang="en" api={api} permissions={permissions} onToast={onToast} />)
  return { api, onToast, user: userEvent.setup() }
}

async function fillAndSave(user: ReturnType<typeof userEvent.setup>, code: string) {
  await user.click(await screen.findByRole('button', { name: o.add }))
  await user.type(screen.getByLabelText(o.code), code)
  await user.type(screen.getByLabelText(manageCopy.en.offers.titleAr), 'خصم')
  await user.type(screen.getByLabelText(manageCopy.en.offers.titleEn), 'Discount')
  await user.type(screen.getByLabelText(o.valuePercent), '20')
  await user.type(screen.getByLabelText(o.maxDiscount), '50')
  await user.click(screen.getByRole('button', { name: manageCopy.en.save }))
}

describe('coupons screen', () => {
  it('shows no access without offers.manage', async () => {
    setup([PERMISSIONS.offersView])
    expect(await screen.findByText(manageCopy.en.noAccess)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: o.add })).toBeNull()
  })

  it('starts empty, creates a coupon and shows its rule from the API data', async () => {
    const { api, user, onToast } = setup()
    expect(await screen.findByText(o.empty)).toBeInTheDocument()
    await fillAndSave(user, 'summer20')
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(manageCopy.en.saved))
    expect(await screen.findByText('SUMMER20')).toBeInTheDocument()
    expect(screen.getByText(/20% off/)).toBeInTheDocument()
    expect((await api.listCoupons()).items[0]).toMatchObject({ code: 'SUMMER20', maxDiscountAmount: 50, discountValue: 20 })
  })

  it('rejects a short code and a duplicate code with a clear message', async () => {
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: o.add }))
    await user.type(screen.getByLabelText(o.code), 'ab')
    await user.click(screen.getByRole('button', { name: manageCopy.en.save }))
    expect(await screen.findByRole('alert')).toHaveTextContent(o.invalidCode)
    await user.click(screen.getByRole('button', { name: manageCopy.en.cancel }))

    await fillAndSave(user, 'DUP20')
    await screen.findByText('DUP20')
    await fillAndSave(user, 'dup20')
    expect(await screen.findByRole('alert')).toHaveTextContent(o.codeTaken)
  })

  it('activates and deactivates from the list', async () => {
    const { api, user } = setup()
    await fillAndSave(user, 'TOGGLE10')
    const toggle = await screen.findByRole('switch', { name: `${o.active}: TOGGLE10` })
    await user.click(toggle)
    await waitFor(async () => expect((await api.listCoupons()).items[0].isActive).toBe(false))
    await waitFor(() => expect(screen.getAllByText(o.statuses.Disabled).length).toBeGreaterThan(1))
  })

  it('deletes after a confirmation click', async () => {
    const { api, user } = setup()
    await fillAndSave(user, 'GONE5')
    await user.click(await screen.findByRole('button', { name: manageCopy.en.edit }))
    await user.click(screen.getByRole('button', { name: manageCopy.en.delete }))
    await user.click(screen.getByRole('button', { name: manageCopy.en.confirmDelete }))
    await waitFor(async () => expect((await api.listCoupons()).items).toHaveLength(0))
  })
})
