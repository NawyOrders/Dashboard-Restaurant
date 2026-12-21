import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countNoun } from '../plural'
import { ApiError, type AdminOrderDetails, type AdminOrderListItem, type PagedResult } from '../api'
import { createMockApi } from '../api/mockApi'
import { translations } from '../i18n'
import { createMockSession } from '../mockAuth'
import OrdersPage from './OrdersPage'

const t = translations.ar
// The board's action buttons are RBAC-gated
const ORDER_STAFF_PERMISSIONS = createMockSession('Staff').user.permissions

function setup() {
  const api = createMockApi({ latencyMs: 0 })
  const onToast = vi.fn()
  const user = userEvent.setup()
  render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={onToast} />)
  return { api, onToast, user }
}

describe('live orders board', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the live columns up to the driver handover, and lists handed-over and received orders in the History tab table', async () => {
    const { onToast, user } = setup()
    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    expect(await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).toBeInTheDocument()
    const preparingColumn = screen.getByRole('region', { name: t.liveOrders.columns.preparing })
    expect(within(preparingColumn).getByRole('heading', { name: 'Ahmed Hassan' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: t.liveOrders.columns.ready })).toBeInTheDocument()
    // The board stops at the driver handover: a received order is history, not a column.
    const outForDeliveryColumn = screen.getByRole('region', { name: t.liveOrders.columns.outForDelivery })
    expect(within(outForDeliveryColumn).getByRole('heading', { name: 'نور خالد' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: t.liveOrders.columns.deliveredToCustomer })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))

    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })
    for (const label of Object.values(t.liveOrders.history.cols)) {
      expect(within(historySection).getByRole('columnheader', { name: label })).toBeInTheDocument()
    }
    expect(await within(historySection).findByText('نور خالد')).toBeInTheDocument()
    expect(within(historySection).getByText('Mariam Samir')).toBeInTheDocument()
    expect(within(historySection).getByText('عمر فتحي')).toBeInTheDocument()
    expect(within(historySection).queryByText('منى عبد الله')).not.toBeInTheDocument()

    const search = within(historySection).getByPlaceholderText(t.liveOrders.history.searchPlaceholder)
    await user.type(search, 'عمر فتحي')
    expect(within(historySection).getByText('عمر فتحي')).toBeInTheDocument()
    expect(within(historySection).queryByText('نور خالد')).not.toBeInTheDocument()

    const createObjectUrl = vi.fn(() => 'blob:mock-csv')
    const revokeObjectUrl = vi.fn()
    vi.stubGlobal('URL', { createObjectURL: createObjectUrl, revokeObjectURL: revokeObjectUrl })
    await user.click(within(historySection).getByRole('button', { name: t.liveOrders.history.exportCsv }))
    expect(createObjectUrl).toHaveBeenCalledTimes(1)
    expect(onToast).toHaveBeenCalledWith(t.liveOrders.history.exported)
  })

  it('marks a handed-over order as received (5 -> 8, Closed), takes it off the board and leaves it in history', async () => {
    const { api, onToast, user } = setup()
    const transition = vi.spyOn(api, 'transitionOrderStatus')

    const outForDeliveryColumn = screen.getByRole('region', { name: t.liveOrders.columns.outForDelivery })
    const card = (await within(outForDeliveryColumn).findByRole('heading', { name: 'نور خالد' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.customerReceived }))
    // A delivery order is Closed once the customer has it; Completed (6) is pickup.
    await waitFor(() => expect(transition).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000105', 8))

    // It leaves the board entirely.
    await waitFor(() => expect(within(outForDeliveryColumn).queryByRole('heading', { name: 'نور خالد' })).not.toBeInTheDocument())
    expect(screen.queryByRole('region', { name: t.liveOrders.columns.deliveredToCustomer })).not.toBeInTheDocument()

    // And it is in the history tab, labelled as received.
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })
    const row = (await within(historySection).findByText('نور خالد')).closest('tr')!
    expect(within(row).getByText(t.liveOrders.columns.deliveredToCustomer)).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(t.liveOrders.moved)
  })

  it('does not show the customer-received action to staff without the status-update permission', async () => {
    const api = createMockApi({ latencyMs: 0 })
    render(<OrdersPage t={t} lang="ar" api={api} permissions={[]} onToast={vi.fn()} />)

    const outForDeliveryColumn = screen.getByRole('region', { name: t.liveOrders.columns.outForDelivery })
    const card = (await within(outForDeliveryColumn).findByRole('heading', { name: 'نور خالد' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return
    expect(within(card).queryByRole('button', { name: t.liveOrders.customerReceived })).not.toBeInTheDocument()
  })

  it('paginates delivered history orders at 10 rows per page', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const items: AdminOrderListItem[] = Array.from({ length: 13 }, (_, idx) => ({
      orderId: `00000000-0000-4000-8000-0000000003${String(idx + 1).padStart(2, '0')}`,
      orderNumber: `ORD-30${String(idx + 1).padStart(2, '0')}`,
      status: 6,
      fulfilmentType: 1,
      branchId: '00000000-0000-4000-8000-0000000000bb',
      customerName: `عميل رقم ${idx + 1}`,
      total: 100 + idx,
      vatAmount: 14,
      createdAtUtc: '2026-12-03T10:00:00Z',
      paymentMethod: 0,
      paymentStatus: 3,
      itemCount: 2,
    }))
    api.listOrders = async (): Promise<PagedResult<AdminOrderListItem>> => ({
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    })

    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={vi.fn()} />)

    await user.click(await screen.findByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })

    expect(await within(historySection).findByText('عميل رقم 1')).toBeInTheDocument()
    expect(within(historySection).getByText('عميل رقم 10')).toBeInTheDocument()
    expect(within(historySection).queryByText('عميل رقم 11')).not.toBeInTheDocument()
    expect(within(historySection).getByText(t.liveOrders.history.showingRange(1, 10, 13))).toBeInTheDocument()

    await user.click(within(historySection).getByRole('button', { name: t.liveOrders.history.nextPage }))
    expect(within(historySection).queryByText('عميل رقم 1')).not.toBeInTheDocument()
    expect(within(historySection).getByText('عميل رقم 11')).toBeInTheDocument()
    expect(within(historySection).getByText('عميل رقم 13')).toBeInTheDocument()
    expect(within(historySection).getByText(t.liveOrders.history.showingRange(11, 13, 13))).toBeInTheDocument()

    const search = within(historySection).getByPlaceholderText(t.liveOrders.history.searchPlaceholder)
    await user.type(search, 'عميل رقم 1')
    expect(within(historySection).getByText('عميل رقم 1')).toBeInTheDocument()
  })

  it('opens the details drawer when clicking an order id in live columns or history table', async () => {
    const { user } = setup()

    // Live tab: click preparing order #ORD-2840 ID
    const preparingColumn = screen.getByRole('region', { name: t.liveOrders.columns.preparing })
    const liveIdBtn = await within(preparingColumn).findByRole('button', { name: '#ORD-2840' })
    await user.click(liveIdBtn)

    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { level: 2, name: t.liveOrders.orderDetails })).toBeInTheDocument()
    expect(within(dialog).getAllByText('Ahmed Hassan').length).toBeGreaterThan(0)
    expect(await within(dialog).findByText('+201001234567')).toBeInTheDocument()

    await user.click(within(dialog).getAllByRole('button', { name: t.actions.close })[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    // History tab: click delivered order #ORD-2837 ID
    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })
    const historyIdBtn = await within(historySection).findByRole('button', { name: '#ORD-2837' })
    const historyRow = historyIdBtn.closest('tr')!
    expect(await within(historyRow).findByText(countNoun('ar', 'items', 2))).toBeInTheDocument()
    await user.click(historyIdBtn)

    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { level: 2, name: t.liveOrders.orderDetails })).toBeInTheDocument()
    expect(within(dialog).getAllByText('نور خالد').length).toBeGreaterThan(0)
    expect(within(dialog).getByText('15 Street 9, Maadi, Cairo')).toBeInTheDocument()
  })

  it('loads order details into the new-column card', async () => {
    setup()
    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    expect(await within(newColumn).findByText('+201001234567')).toBeInTheDocument()
  })

  it('shows مراجعة الدفع on InstaPay orders, opens the review drawer with details & proof, and confirms receipt', async () => {
    const { api, onToast, user } = setup()
    const baseDetails = api.getOrderDetails.bind(api)
    vi.spyOn(api, 'getOrderDetails').mockImplementation(async (id, signal): Promise<AdminOrderDetails> => {
      const detail = await baseDetails(id, signal)
      if (id !== '00000000-0000-4000-8000-000000000101') return detail
      return {
        ...detail,
        customerNotes: 'اتصل عند الوصول',
        payment: {
          ...detail.payment!,
          proofUrl: 'https://cdn.example.test/instapay-proof.jpg',
        },
      }
    })
    const confirmPayment = vi.spyOn(api, 'confirmPayment')
    const acceptOrder = vi.spyOn(api, 'acceptOrder')

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    expect(within(card).queryByRole('button', { name: t.liveOrders.accept })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: t.liveOrders.reviewPayment }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByText('منى عبد الله').length).toBeGreaterThan(0)
    expect(within(dialog).getByText('اتصل عند الوصول')).toBeInTheDocument()
    const proofImg = await within(dialog).findByRole('img', { name: t.liveOrders.proofImage })
    expect(proofImg).toHaveAttribute('src', 'https://cdn.example.test/instapay-proof.jpg')

    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.confirmReceipt }))

    await waitFor(() => expect(confirmPayment).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000101'))
    await waitFor(() => expect(acceptOrder).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000101'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(within(newColumn).queryByRole('heading', { name: 'منى عبد الله' })).not.toBeInTheDocument())
    const preparingColumn = screen.getByRole('region', { name: t.liveOrders.columns.preparing })
    expect(within(preparingColumn).getByRole('heading', { name: 'منى عبد الله' })).toBeInTheDocument()
    expect(onToast).toHaveBeenCalledWith(t.liveOrders.moved)
  })

  it('shows مراجعة الدفع for cash wallet orders and closes the overlay drawer on close click', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const walletOrder: AdminOrderListItem = {
      orderId: '00000000-0000-4000-8000-000000000199',
      orderNumber: 'ORD-2999',
      status: 0,
      fulfilmentType: 0,
      branchId: '00000000-0000-4000-8000-0000000000bb',
      customerName: 'كريم طارق',
      total: 185,
      vatAmount: 25.9,
      createdAtUtc: '2026-11-25T09:00:00Z',
      paymentMethod: 2,
      paymentStatus: 2,
      itemCount: 2,
    }
    api.listOrders = async (): Promise<PagedResult<AdminOrderListItem>> => ({
      items: [walletOrder],
      totalCount: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    })
    const baseDetails = api.getOrderDetails.bind(api)
    api.getOrderDetails = async (id, signal): Promise<AdminOrderDetails> => {
      if (id !== walletOrder.orderId) return baseDetails(id, signal)
      return {
        ...walletOrder,
        branchNameAr: 'فرع المعادي',
        branchNameEn: 'Maadi Branch',
        areaId: null,
        address: '10 شارع النصر، المعادي',
        contactPhone: '+201099988877',
        customerNotes: null,
        rejectionReason: null,
        subTotal: 160,
        deliveryFee: 25,
        productDiscountAmount: 0,
        deliveryDiscountAmount: 0,
        vatRate: 14,
        vatBaseAmount: 185,
        modifiedAtUtc: null,
        items: [
          {
            orderItemId: 'item-1',
            menuItemId: 'm1',
            itemSizeId: null,
            itemName: 'سندوتش برجر',
            sizeName: 'كبير',
            unitPrice: 80,
            quantity: 2,
            lineTotal: 160,
          },
        ],
        payment: {
          paymentId: 'pay-wallet-1',
          paymentMethod: 2,
          paymentStatus: 2,
          accountIdentifier: '01001234567',
          requiresVerificationProof: true,
          proofUrl: 'https://cdn.example.test/wallet-proof.jpg',
          proofUrlExpiresAtUtc: null,
        },
      }
    }

    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={vi.fn()} />)

    const card = (await screen.findByRole('heading', { name: 'كريم طارق' })).closest('article')!
    expect(within(card).queryByRole('button', { name: t.liveOrders.accept })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: t.liveOrders.reviewPayment }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('سندوتش برجر (كبير)')).toBeInTheDocument()
    expect(within(dialog).getByText('01001234567')).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: t.liveOrders.proofImage })).toHaveAttribute(
      'src',
      'https://cdn.example.test/wallet-proof.jpg',
    )

    const closeButtons = within(dialog).getAllByRole('button', { name: t.actions.close })
    await user.click(closeButtons[0])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps قبول الطلب directly on cash orders and moves to preparing on accept', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const cashOrder: AdminOrderListItem = {
      orderId: '00000000-0000-4000-8000-000000000188',
      orderNumber: 'ORD-2988',
      status: 0,
      fulfilmentType: 1,
      branchId: '00000000-0000-4000-8000-0000000000bb',
      customerName: 'عميل كاش',
      total: 95,
      vatAmount: 13.3,
      createdAtUtc: '2026-11-25T09:00:00Z',
      paymentMethod: 0,
      paymentStatus: 0,
      itemCount: 2,
    }
    api.listOrders = async (): Promise<PagedResult<AdminOrderListItem>> => ({
      items: [cashOrder],
      totalCount: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    })
    const acceptOrder = vi.spyOn(api, 'acceptOrder').mockResolvedValueOnce()

    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={vi.fn()} />)

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'عميل كاش' })).closest('article')!
    expect(within(card).queryByRole('button', { name: t.liveOrders.reviewPayment })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: t.liveOrders.accept }))

    await waitFor(() => expect(acceptOrder).toHaveBeenCalledWith(cashOrder.orderId))
  })

  it('explains when payment proof is still AwaitingProof (Payment.NotInSubmittableState) and refreshes proof status', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const awaitingOrder: AdminOrderListItem = {
      orderId: '00000000-0000-4000-8000-000000000177',
      orderNumber: '#ORD-20261204-0004',
      status: 0,
      fulfilmentType: 1,
      branchId: '00000000-0000-4000-8000-0000000000bb',
      customerName: 'omar salem',
      total: 120,
      vatAmount: 16.8,
      createdAtUtc: '2026-12-04T00:08:00Z',
      paymentMethod: 1,
      paymentStatus: 1,
      itemCount: 2,
    }
    api.listOrders = async (): Promise<PagedResult<AdminOrderListItem>> => ({
      items: [awaitingOrder],
      totalCount: 1,
      page: 1,
      pageSize: 100,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    })
    let currentPaymentStatus = 1
    let currentProofUrl: string | null = null
    api.getOrderDetails = async (): Promise<AdminOrderDetails> => ({
      ...awaitingOrder,
      branchNameAr: 'محطة الرمل',
      branchNameEn: 'Raml Station',
      areaId: null,
      address: null,
      contactPhone: '+201021087077',
      customerNotes: null,
      rejectionReason: null,
      subTotal: 105,
      deliveryFee: 0,
      productDiscountAmount: 0,
      deliveryDiscountAmount: 0,
      vatRate: 14,
      vatBaseAmount: 120,
      modifiedAtUtc: null,
      items: [],
      payment: {
        paymentId: 'pay-awaiting-1',
        paymentMethod: 1,
        paymentStatus: currentPaymentStatus,
        accountIdentifier: 'TEST-instapay@example.com',
        requiresVerificationProof: true,
        proofUrl: currentProofUrl,
        proofUrlExpiresAtUtc: null,
      },
    })
    vi.spyOn(api, 'confirmPayment').mockRejectedValueOnce(
      new ApiError('validation', { 'Payment.NotInSubmittableState': 'The payment is not in a submittable state.' }),
    )

    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={vi.fn()} />)

    const card = (await screen.findByRole('heading', { name: 'omar salem' })).closest('article')!
    expect(within(card).getByText('#ORD-20261204-0004')).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: t.liveOrders.reviewPayment }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.confirmReceipt }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t.liveOrders.proofNotReadyError)

    currentPaymentStatus = 2
    currentProofUrl = 'https://cdn.example.test/uploaded-later.jpg'
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.refreshProof }))
    expect(await within(dialog).findByRole('img', { name: t.liveOrders.proofImage })).toHaveAttribute(
      'src',
      'https://cdn.example.test/uploaded-later.jpg',
    )
  })

  it('notifies the shell after a successful mutation so the sidebar badge refreshes', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const onOrdersChanged = vi.fn()
    const user = userEvent.setup()
    render(<OrdersPage t={t} lang="ar" api={api} permissions={ORDER_STAFF_PERMISSIONS} onToast={vi.fn()} onOrdersChanged={onOrdersChanged} />)

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reviewPayment }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.confirmReceipt }))
    await waitFor(() => expect(onOrdersChanged).toHaveBeenCalled())
  })

  it('rejects a new order with a reason through the reject endpoint', async () => {
    const { api, onToast, user } = setup()
    const rejectOrder = vi.spyOn(api, 'rejectOrder')

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reject }))

    // The reason is asked for in a dialog, not a browser prompt.
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), '  خارج نطاق التوصيل  ')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.reject }))

    await waitFor(() => expect(rejectOrder).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000101', 'خارج نطاق التوصيل'))
    await waitFor(() => expect(within(newColumn).queryByRole('heading', { name: 'منى عبد الله' })).not.toBeInTheDocument())
    expect(onToast).toHaveBeenCalledWith(t.liveOrders.rejected)
  })

  it('does not reject when the reason is left empty', async () => {
    const { api, user } = setup()
    const rejectOrder = vi.spyOn(api, 'rejectOrder')

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reject }))
    const dialog = await screen.findByRole('dialog')
    // An empty reason is refused with a visible message, not silently ignored.
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.reject }))
    expect(await within(dialog).findByText(t.liveOrders.reasonRequired)).toBeInTheDocument()
    expect(rejectOrder).not.toHaveBeenCalled()
    // Dismissing the dialog cancels the rejection.
    await user.click(within(dialog).getByRole('button', { name: t.actions.cancel }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(within(newColumn).getByRole('heading', { name: 'منى عبد الله' })).toBeInTheDocument()
  })

  it('keeps the dialog, the typed reason and a specific message when the server refuses the rejection', async () => {
    const { api, onToast, user } = setup()
    vi.spyOn(api, 'rejectOrder').mockRejectedValueOnce(new ApiError('validation'))

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reject }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), 'خارج نطاق التوصيل')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.reject }))

    // The order was already accepted or rejected: say that, do not offer a retry
    // that cannot work, and do not make the person type the reason again.
    expect(await within(dialog).findByText(t.liveOrders.rejectNoLongerAllowed)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox')).toHaveValue('خارج نطاق التوصيل')
    expect(onToast).not.toHaveBeenCalled()
  })

  it('moves a rejected order off the board and into history, not out of the product', async () => {
    const { user } = setup()

    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reject }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox'), 'خارج نطاق التوصيل')
    await user.click(within(dialog).getByRole('button', { name: t.liveOrders.reject }))
    await waitFor(() => expect(within(newColumn).queryByRole('heading', { name: 'منى عبد الله' })).not.toBeInTheDocument())

    await user.click(screen.getByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })
    expect(await within(historySection).findByText('منى عبد الله')).toBeInTheDocument()
    expect(within(historySection).getAllByText(t.liveOrders.columns.rejected).length).toBeGreaterThan(0)
  })

  it('names the action in the dialog title and the field in the label', async () => {
    const { user } = setup()
    const newColumn = screen.getByRole('region', { name: t.liveOrders.columns.new })
    const card = (await within(newColumn).findByRole('heading', { name: 'منى عبد الله' })).closest('article')
    if (!card) return

    await user.click(within(card).getByRole('button', { name: t.liveOrders.reject }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: t.liveOrders.rejectOrderTitle })).toBeInTheDocument()
    expect(within(dialog).getByLabelText(t.liveOrders.rejectReasonPrompt)).toBeInTheDocument()
    // The same words twice was the bug: the title is the action, the label the field.
    expect(t.liveOrders.rejectOrderTitle).not.toBe(t.liveOrders.rejectReasonPrompt)
  })

  it('advances an accepted order through preparing and ready with the state-machine codes', async () => {
    const { api, user } = setup()
    const transition = vi.spyOn(api, 'transitionOrderStatus')

    const preparingColumn = screen.getByRole('region', { name: t.liveOrders.columns.preparing })
    const card = (await within(preparingColumn).findByRole('heading', { name: 'Ahmed Hassan' })).closest('article')
    expect(card).not.toBeNull()
    if (!card) return

    // Accepted (1) -> Preparing (3)
    await user.click(within(card).getByRole('button', { name: t.liveOrders.preparing }))
    await waitFor(() => expect(transition).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000102', 3))

    // Preparing (3) -> Ready (4): the card stays in the preparing column until ready
    const readyColumn = screen.getByRole('region', { name: t.liveOrders.columns.ready })
    await waitFor(() => expect(within(card).queryByRole('button', { name: t.liveOrders.markReady })).toBeInTheDocument())
    await user.click(within(card).getByRole('button', { name: t.liveOrders.markReady }))
    await waitFor(() => expect(transition).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000102', 4))
    await waitFor(() => expect(within(readyColumn).getByRole('heading', { name: 'Ahmed Hassan' })).toBeInTheDocument())
  })

  it('shows a retry action when loading orders fails', async () => {
    const api = createMockApi({ latencyMs: 0, fail: true })
    render(<OrdersPage t={t} lang="ar" api={api} onToast={vi.fn()} />)
    // The panel names the reason the adapter reported, not a generic line.
    expect(await screen.findByText('حدثت مشكلة في الخادم. حاول مرة أخرى بعد قليل.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.actions.retry })).toBeInTheDocument()
  })

  it('renders responsive order cards on small screens in the History tab and keeps order details clickable', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('767px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    const { user } = setup()
    await user.click(await screen.findByRole('tab', { name: new RegExp(t.liveOrders.tabHistory) }))
    const historySection = screen.getByRole('region', { name: t.liveOrders.tabHistory })

    expect(within(historySection).queryByRole('table')).not.toBeInTheDocument()
    expect(await within(historySection).findByText('نور خالد')).toBeInTheDocument()

    await user.click(within(historySection).getByRole('button', { name: '#ORD-2837' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { level: 2, name: t.liveOrders.orderDetails })).toBeInTheDocument()
  })
})
