import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHttpApi } from './httpApi'

const NAMES = ['New', 'Accepted', 'Rejected', 'Preparing', 'Ready', 'OutForDelivery', 'Completed', 'CancelledByRestaurant', 'Closed']

let base = ''
const seen: string[] = []
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const statuses = url.searchParams.get('statuses')
  seen.push(url.search)
  res.setHeader('Content-Type', 'application/json')
  if (statuses) {
    const bad = statuses.split(',').map((s) => s.trim()).filter((s) => s && !NAMES.includes(s))
    if (bad.length > 0) {
      res.statusCode = 422
      res.end(JSON.stringify({
        statusCode: 422, isSuccess: false, data: null,
        errors: { Statuses: 'Statuses contains one or more invalid values' },
        timestamp: new Date().toISOString(),
      }))
      return
    }
  }
  res.statusCode = 200
  res.end(JSON.stringify({
    statusCode: 200, isSuccess: true, errors: null,
    data: {
      items: [{ orderId: '11111111-1111-4111-8111-111111111111', orderNumber: 'ORD-1', status: 'New', fulfilmentType: 'Pickup', branchId: 'b1', customerName: 'Mona', total: 100, vatAmount: 14, createdAtUtc: new Date().toISOString(), paymentMethod: 'Cash', paymentStatus: 'Paid', itemCount: 2 }],
      totalCount: 1, page: 1, pageSize: 100, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
    },
  }))
})

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
})
afterAll(() => server.close())

describe('the statuses filter against a contract that validates the enum names', () => {
  it('rejects the old numeric list the way the tenant did', async () => {
    const response = await fetch(`${base}/api/v1/admin/orders?statuses=0,1,3,4,5`)
    const body = await response.json()
    expect(response.status).toBe(422)
    expect(body.errors.Statuses).toContain('invalid')
  })

  it('accepts what the client sends now, and the board gets its orders', async () => {
    const api = createHttpApi({ baseUrl: base, getAccessToken: () => 'token' })
    const page = await api.listOrders({ statuses: '0,1,3,4,5', pageNumber: 1, pageSize: 100 })
    expect(page.items).toHaveLength(1)
    expect(seen[seen.length - 1]).toContain('statuses=New%2CAccepted%2CPreparing%2CReady%2COutForDelivery')
  })
})
