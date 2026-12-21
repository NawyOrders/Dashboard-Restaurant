import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHttpApi } from './httpApi'

const fetchMock = vi.fn<typeof fetch>()

function respond(body: unknown, status = 200, headers: Record<string, string> = {}) {
  const payload = status === 304 ? null : JSON.stringify(body)
  fetchMock.mockResolvedValueOnce(new Response(payload, { status, headers }))
}

function api(token: string | null = 'server-token') {
  return createHttpApi({
    baseUrl: 'https://api.test/',
    getAccessToken: () => token,
    fetchImpl: fetchMock,
    timeoutMs: 1_000,
  })
}

function headerOf(init: RequestInit | undefined, name: string) {
  return (init?.headers as Record<string, string> | undefined)?.[name]
}

const orderItem = {
  orderId: '00000000-0000-4000-8000-000000000101',
  orderNumber: 'ORD-2841',
  status: 2,
  fulfilmentType: 1,
  branchId: '00000000-0000-4000-8000-0000000000bb',
  customerName: 'Mona',
  total: 148.5,
  vatAmount: 20.79,
  createdAtUtc: '2026-11-11T09:12:00Z',
  paymentMethod: 1,
  paymentStatus: 1,
}

function paged(items: unknown[] = [orderItem]) {
  return {
    statusCode: 200,
    isSuccess: true,
    data: {
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 20,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    },
  }
}

beforeEach(() => {
  fetchMock.mockReset()
})

describe('HTTP API adapter', () => {
  it('fetches order details from the admin endpoint', async () => {
    respond({
      statusCode: 200,
      isSuccess: true,
      data: {
        ...orderItem,
        contactPhone: '+201001234567',
        subTotal: 127.71,
        items: [{
          orderItemId: 'i1',
          menuItemId: 'm1',
          itemSizeId: null,
          itemName: 'Classic Smash Burger',
          sizeName: 'Double',
          unitPrice: 63.85,
          quantity: 2,
          lineTotal: 127.71,
        }],
        payment: null,
      },
    })
    const details = await api().getOrderDetails(orderItem.orderId)
    const [url] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://api.test/api/v1/admin/orders/${orderItem.orderId}`)
    expect(details.contactPhone).toBe('+201001234567')
    expect(details.items).toHaveLength(1)
    expect(details.items[0].quantity).toBe(2)
  })

  it('returns the receipt as raw HTML without JSON unwrapping', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<!DOCTYPE html><html><body>Receipt</body></html>', { status: 200 }))
    const html = await api().getOrderReceiptHtml(orderItem.orderId)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://api.test/api/v1/admin/orders/${orderItem.orderId}/receipt?format=html`)
    expect(headerOf(init, 'Authorization')).toBe('Bearer server-token')
    expect(html).toContain('Receipt')
  })

  it('posts accept and reject to the review routes without the admin prefix', async () => {
    respond({ statusCode: 200, isSuccess: true, data: null })
    await api().acceptOrder(orderItem.orderId)
    const [acceptUrl, acceptInit] = fetchMock.mock.calls[0]
    expect(acceptUrl).toBe(`https://api.test/api/v1/orders/${orderItem.orderId}/accept`)
    expect(acceptInit?.method).toBe('POST')
    expect(acceptInit?.body).toBeUndefined()

    respond({ statusCode: 200, isSuccess: true, data: null })
    await api().rejectOrder(orderItem.orderId, ' لا يتوفر الصنف ')
    const [rejectUrl, rejectInit] = fetchMock.mock.calls[1]
    expect(rejectUrl).toBe(`https://api.test/api/v1/orders/${orderItem.orderId}/reject`)
    expect(JSON.parse(rejectInit?.body as string)).toEqual({ rejectionReason: 'لا يتوفر الصنف' })
  })

  it('validates reject input before calling the server', async () => {
    await expect(api().rejectOrder('', 'reason')).rejects.toMatchObject({ code: 'validation' })
    await expect(api().rejectOrder('id', '  ')).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('builds the admin orders query, sends the bearer token and parses the envelope', async () => {
    respond(paged())
    const result = await api().listOrders({ status: 2, pageNumber: 1, pageSize: 10 })

    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({ orderId: orderItem.orderId, status: 2, total: 148.5 })

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://api.test/api/v1/admin/orders?status=Rejected&pageNumber=1&pageSize=10')
    expect(headerOf(init, 'Authorization')).toBe('Bearer server-token')
    expect(init).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
    expect(headerOf(init, 'Content-Type')).toBeUndefined()
  })

  it('carries the statuses filter to the wire in the names the API documents', async () => {
    respond(paged())
    await api().listOrders({ statuses: '2,5,6,7,8', pageNumber: 1, pageSize: 100 })
    const filtered = new URL(String(fetchMock.mock.calls[0][0]))
    expect(filtered.searchParams.get('statuses')).toBe('Rejected,OutForDelivery,Completed,CancelledByRestaurant,Closed')

    respond(paged())
    await api().listOrders({ pageNumber: 1 })
    const plain = new URL(String(fetchMock.mock.calls[1][0]))
    expect(plain.searchParams.has('statuses')).toBe(false)
  })

  it('sends the single status, payment method and transition target by name', async () => {
    respond(paged())
    await api().listOrders({ status: 3, paymentMethod: 1 })
    const query = new URL(String(fetchMock.mock.calls[0][0]))
    expect(query.searchParams.get('status')).toBe('Preparing')
    expect(query.searchParams.get('paymentMethod')).toBe('InstaPay')

    respond({ statusCode: 200, isSuccess: true, data: null })
    await api().transitionOrderStatus('abc', 4)
    const body = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))
    expect(body).toEqual({ targetStatus: 'Ready' })
  })

  it('reads the status and payment status names the API actually returns', async () => {
    respond(paged([
      { ...orderItem, status: 'CancelledByRestaurant', paymentStatus: 'PaymentConfirmed' },
      { ...orderItem, orderId: '00000000-0000-4000-8000-000000000102', status: 'Completed', paymentStatus: 'Refunded' },
    ]))
    const page = await api().listOrders()
    expect(page.items.map((item) => item.status)).toEqual([7, 6])
    expect(page.items.map((item) => item.paymentStatus)).toEqual([3, 6])
  })

  it('skips an order it cannot read instead of dropping the whole page', async () => {
    respond(paged([
      { ...orderItem, status: 'SomethingNewTheApiAdded' },
      { ...orderItem, orderId: '00000000-0000-4000-8000-000000000103', status: 'Completed' },
    ]))
    const page = await api().listOrders()
    expect(page.items).toHaveLength(1)
    expect(page.items[0].status).toBe(6)
  })

  it('refuses to call the server without an access token', async () => {
    await expect(api(null).listOrders()).rejects.toMatchObject({ code: 'unauthorized' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'validation'],
    [422, 'validation'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [409, 'conflict'],
    [429, 'rateLimited'],
    [500, 'service'],
    [503, 'service'],
  ])('maps HTTP %s to %s without leaking the body', async (status, code) => {
    respond({ errors: { detail: 'internal secret' } }, status as number)
    await expect(api().listOrders()).rejects.toMatchObject({ code, message: code })
  })

  it('refreshes once and retries a 401 request with the updated access token', async () => {
    let token = 'stale-token'
    const onUnauthorized = vi.fn(async () => {
      token = 'fresh-token'
      return token
    })
    const authedApi = createHttpApi({
      baseUrl: 'https://api.test/',
      getAccessToken: () => token,
      onUnauthorized,
      fetchImpl: fetchMock,
      timeoutMs: 1_000,
    })

    respond({ errors: { detail: 'expired' } }, 401)
    respond(paged([orderItem]))

    const result = await authedApi.listOrders()
    expect(result.items).toHaveLength(1)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(headerOf(fetchMock.mock.calls[0][1], 'Authorization')).toBe('Bearer stale-token')
    expect(headerOf(fetchMock.mock.calls[1][1], 'Authorization')).toBe('Bearer fresh-token')
  })

  it('does not retry a second 401 after refresh or when refresh returns null', async () => {
    const onUnauthorized = vi.fn().mockResolvedValueOnce('fresh-token').mockResolvedValueOnce(null)
    const authedApi = createHttpApi({
      baseUrl: 'https://api.test/',
      getAccessToken: () => 'stale-token',
      onUnauthorized,
      fetchImpl: fetchMock,
      timeoutMs: 1_000,
    })

    respond({ errors: { detail: 'expired' } }, 401)
    respond({ errors: { detail: 'still unauthorized' } }, 401)
    await expect(authedApi.listOrders()).rejects.toMatchObject({ code: 'unauthorized' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    respond({ errors: { detail: 'expired' } }, 401)
    await expect(authedApi.listOrders()).rejects.toMatchObject({ code: 'unauthorized' })
    expect(onUnauthorized).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('rejects malformed envelopes and malformed order rows', async () => {
    respond({ isSuccess: true, data: null })
    await expect(api().listOrders()).rejects.toMatchObject({ code: 'invalidResponse' })

    respond(paged([{ orderId: 'x' }]))
    await expect(api().listOrders()).rejects.toMatchObject({ code: 'invalidResponse' })
  })

  it('parses string enum values for status, fulfilmentType, paymentMethod, and paymentStatus', async () => {
    respond(
      paged([
        {
          orderId: '01a24c8c-004f-7732-86c9-19e3c77a1307',
          orderNumber: '#ORD-20261206-0002',
          status: 'New',
          fulfilmentType: 'Pickup',
          branchId: '3fdcbf1f-cfa3-f438-59a2-efee9be84b41',
          customerName: 'omar salem',
          total: 120.0,
          vatAmount: null,
          createdAtUtc: '2026-12-06T18:09:33.436326+00:00',
          paymentMethod: 'Cash',
          paymentStatus: 'CashDue',
        },
        {
          orderId: '01a24859-f49d-7745-bdc4-166c661c4510',
          orderNumber: '#ORD-20261206-0001',
          status: 'Accepted',
          fulfilmentType: 'Delivery',
          branchId: '58dddd42-137f-b99b-5146-db2a090ac65d',
          customerName: 'Seif ahmed',
          total: 595.0,
          vatAmount: null,
          createdAtUtc: '2026-12-06T18:05:00+00:00',
          paymentMethod: 'InstaPay',
          paymentStatus: 'ProofSubmitted',
        },
      ]),
    )
    const result = await api().listOrders()
    expect(result.items).toHaveLength(2)
    expect(result.items[0]).toMatchObject({
      status: 0,
      fulfilmentType: 1,
      paymentMethod: 0,
      paymentStatus: 0,
    })
    expect(result.items[1]).toMatchObject({
      status: 1,
      fulfilmentType: 0,
      paymentMethod: 1,
      paymentStatus: 2,
    })
  })

  it('reports network failure as a safe network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await expect(api().listOrders()).rejects.toMatchObject({ code: 'network' })
  })

  it('posts a validated status transition with an encoded id', async () => {
    respond({ isSuccess: true, data: null })
    await api().transitionOrderStatus('abc/123', 3)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://api.test/api/v1/admin/orders/abc%2F123/transition-status')
    expect(init).toMatchObject({ method: 'POST' })
    expect(JSON.parse(init!.body as string)).toEqual({ targetStatus: 'Preparing' })
  })

  it('validates transition input before calling the server', async () => {
    await expect(api().transitionOrderStatus('', 3)).rejects.toMatchObject({ code: 'validation' })
    await expect(api().transitionOrderStatus('id', 3.5)).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns a not-modified result for a matching branding ETag', async () => {
    respond(null, 304, { ETag: '"v1"' })
    const result = await api().getBranding('"v1"')
    expect(result).toEqual({ notModified: true, etag: '"v1"' })
    const [, init] = fetchMock.mock.calls[0]
    expect(headerOf(init, 'If-None-Match')).toBe('"v1"')
  })

  it('keeps the API field errors on a validation failure', async () => {
    respond(
      {
        statusCode: 422,
        isSuccess: false,
        data: null,
        errors: { 'Offer.OfferPriceMustBeLessThanOriginal': 'Offer sale price must be greater than 0 and strictly less than the original price.' },
      },
      422,
    )
    await expect(api().getBranding()).rejects.toMatchObject({
      code: 'validation',
      fieldErrors: { 'Offer.OfferPriceMustBeLessThanOriginal': 'Offer sale price must be greater than 0 and strictly less than the original price.' },
    })
  })

  it('parses branding and prefers the response ETag', async () => {
    respond(
      {
        isSuccess: true,
        data: {
          tenantId: '00000000-0000-4000-8000-0000000000aa',
          nameEn: 'Karam Al-Sham',
          primaryColor: '#A01F13',
          socialLinks: { instagram: 'https://instagram.com/example', bad: 5 },
          eTag: '"body-etag"',
        },
      },
      200,
      { ETag: '"header-etag"' },
    )
    const result = await api().getBranding()
    expect(result.notModified).toBe(false)
    if (!result.notModified) {
      expect(result.branding.nameEn).toBe('Karam Al-Sham')
      expect(result.branding.socialLinks).toEqual({ instagram: 'https://instagram.com/example' })
      expect(result.etag).toBe('"header-etag"')
    }
  })
})

describe('HTTP API adapter: loyalty (owner only)', () => {
  const ID = '00000000-0000-4000-8000-0000000000a1'
  const ok = (data: unknown, status = 200) => respond({ statusCode: status, isSuccess: true, data, errors: null }, status)
  const reward = {
    id: ID,
    titleAr: 'خصم',
    titleEn: 'Off',
    rewardType: 'FixedDiscountVoucher',
    pointsCost: 100,
    discountValue: 20,
    isActive: true,
    sortOrder: 0,
  }

  it('loads the config from the admin loyalty path with the bearer token', async () => {
    ok({ isEnabled: false, version: 0 })
    const config = await api().getLoyaltyConfig()
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('https://api.test/api/v1/admin/loyalty/config')
    expect(init?.method).toBe('GET')
    expect(headerOf(init, 'Authorization')).toBe('Bearer server-token')
    expect(init?.credentials).toBe('omit')
    expect(config.version).toBe(0)
  })

  it('refuses every call without a session token and never touches the network', async () => {
    const a = api(null)
    await expect(a.getLoyaltyConfig()).rejects.toMatchObject({ code: 'unauthorized' })
    await expect(a.setLoyaltyStatus(true)).rejects.toMatchObject({ code: 'unauthorized' })
    await expect(a.listLoyaltyRewards()).rejects.toMatchObject({ code: 'unauthorized' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('PUTs the whole config and PATCHes the status with a boolean body', async () => {
    ok({ isEnabled: true, version: 2 })
    await api().setLoyaltyStatus(true)
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://api.test/api/v1/admin/loyalty/status')
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ isEnabled: true })
  })

  it.each([[403, 'forbidden'], [401, 'unauthorized'], [409, 'conflict'], [422, 'validation'], [500, 'service']])(
    'maps HTTP %d to %s and keeps field errors out of thrown messages',
    async (status, code) => {
      respond({ statusCode: status, isSuccess: false, data: null, errors: { 'Loyalty.BaseTierMissing': 'secret detail' } }, status)
      const error = await api().saveLoyaltyConfig({} as never).catch((e) => e)
      expect(error.code).toBe(code)
      expect(String(error.message)).toBe(code)
    },
  )

  it('rejects a 200 envelope that says failure', async () => {
    respond({ statusCode: 200, isSuccess: false, data: null, errors: { x: 'y' } })
    await expect(api().getLoyaltyConfig()).rejects.toMatchObject({ code: 'invalidResponse' })
  })

  it('lists rewards with the isActive filter and parses an array', async () => {
    ok([reward])
    const list = await api().listLoyaltyRewards(false)
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://api.test/api/v1/admin/loyalty/rewards?isActive=false')
    expect(list[0]).toMatchObject({ id: ID, rewardType: 'FixedDiscountVoucher' })
    ok([reward])
    await api().listLoyaltyRewards()
    expect(String(fetchMock.mock.calls[1][0])).toBe('https://api.test/api/v1/admin/loyalty/rewards')
  })

  it('sends only the fields the reward type allows, even when stale ones are passed', async () => {
    ok(reward, 201)
    await api().createLoyaltyReward({
      titleAr: 'توصيل',
      titleEn: 'Delivery',
      rewardType: 'FreeDeliveryVoucher',
      pointsCost: 50,
      discountValue: null,
      menuItemId: null,
    })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body).toMatchObject({ rewardType: 'FreeDeliveryVoucher', menuItemId: null, itemSizeId: null, discountValue: null, maxDiscountAmount: null })
  })

  it('does not call the network for a reward the rules reject', async () => {
    await expect(api().createLoyaltyReward({ titleAr: 'a', titleEn: 'b', rewardType: 'FreeMenuItem', pointsCost: 5 })).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('blocks path injection through the reward id', async () => {
    const a = api()
    for (const bad of ['../config', `${ID}/../../x`, 'abc', '', `${ID}?x=1`]) {
      await expect(a.deleteLoyaltyReward(bad)).rejects.toMatchObject({ code: 'validation' })
      await expect(a.setLoyaltyRewardStatus(bad, true)).rejects.toMatchObject({ code: 'validation' })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('soft-deletes with DELETE and accepts a null data envelope', async () => {
    ok(null)
    await expect(api().deleteLoyaltyReward(ID)).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE')
    expect(String(fetchMock.mock.calls[0][0])).toBe(`https://api.test/api/v1/admin/loyalty/rewards/${ID}`)
  })

  it('validates an image request before asking for a signed address', async () => {
    await expect(api().createLoyaltyImageUploadUrl({ fileName: 'x.svg', contentType: 'image/svg+xml', sizeBytes: 10 })).rejects.toMatchObject({ code: 'validation' })
    expect(fetchMock).not.toHaveBeenCalled()
    ok({ objectKey: 'tenant/k.webp', uploadUrl: 'https://s3.test/put', contentType: 'image/webp', maximumSizeBytes: 5242880, expiresAtUtc: '2026-11-29T00:00:00Z' })
    const url = await api().createLoyaltyImageUploadUrl({ fileName: 'x.webp', contentType: 'image/webp', sizeBytes: 10 })
    expect(url.objectKey).toBe('tenant/k.webp')
  })
})
