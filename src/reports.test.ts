import { describe, expect, it } from 'vitest'
import { createMockApi } from './api/mockApi'
import { translations } from './i18n'
import { buildReportsCsv } from './reports'
import { formatNumber } from './orders'

describe('reports CSV export', () => {
  it('includes summary metrics, payment split, and best sellers', async () => {
    const api = createMockApi({ latencyMs: 0 })
    const summary = await api.getReportsSummary('week')
    const csv = buildReportsCsv(summary, translations.ar, 'ar')

    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('ملخص التقرير')
    expect(csv).toContain('آخر 7 أيام')
    // The demo summary is computed from the seeded orders, so the CSV is
    // checked against the summary it came from rather than a pinned figure.
    expect(csv).toContain(formatNumber(summary.revenue, 'ar'))
    expect(csv).toContain('طرق الدفع')
    for (const payment of summary.payments) {
      expect(csv).toContain(`${formatNumber(payment.percentage, 'ar')}%`)
      expect(csv).toContain(formatNumber(payment.count, 'ar'))
    }
    expect(csv).toContain('الأكثر مبيعاً')
    expect(summary.bestSellers.length).toBeGreaterThan(0)
    expect(csv).toContain(summary.bestSellers[0].nameAr)
  })
})
