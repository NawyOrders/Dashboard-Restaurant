import { useEffect, useState } from 'react'
import type { Lang, T } from '../i18n'
import { BanknoteIcon, CreditCardIcon, SearchXIcon, WalletIcon } from '../icons'
import { formatOrderTotal, numberLocale } from '../orders'
import { countNoun } from '../plural'
import { useStatusStyle } from '../useStatusStyle'
import type { HistoryDaysFilter, HistoryFilters, HistoryStatusFilter, HistoryTypeFilter } from '../historyFilters'
import type { LiveOrder, LiveOrderPayment, LiveOrderStatus } from '../types'

type Props = {
  /** Already filtered by the page, so the count here is the count shown. */
  orders: LiveOrder[]
  filters: HistoryFilters
  onFiltersChange: (filters: HistoryFilters) => void
  t: T
  lang: Lang
  onToast: (message: string, kind?: 'success' | 'error') => void
  onSelectOrder?: (order: LiveOrder) => void
}

const PAGE_SIZE = 10

function buildPageList(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, idx) => idx + 1)
  const pages: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis')
  pages.push(total)
  return pages
}

function PaymentIcon({ method, className }: { method: LiveOrderPayment; className?: string }) {
  if (method === 'cash') return <BanknoteIcon className={className} />
  if (method === 'instapay') return <CreditCardIcon className={className} />
  return <WalletIcon className={className} />
}

function formatHistoryTimestamp(iso: string | undefined, lang: Lang): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(numberLocale(lang), {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function formatItemsCell(order: LiveOrder, lang: Lang): string {
  const count = order.itemCount > 0 ? order.itemCount : order.lines.length
  if (count > 0) return countNoun(lang, 'items', count)
  return '—'
}

// A row shows the status the API actually gave the order, not a collapsed
// bucket: Accepted reads Accepted, not Preparing. Completed and Closed are the
// two end states the product calls "customer received".
function orderStatusLabel(order: LiveOrder, t: T): string {
  switch (order.statusCode) {
    case 0:
      return t.liveOrders.columns.new
    case 1:
      return t.liveOrders.history.accepted
    case 2:
      return t.liveOrders.columns.rejected
    case 3:
      return t.liveOrders.columns.preparing
    case 4:
      return t.liveOrders.columns.ready
    case 5:
      return t.liveOrders.columns.outForDelivery
    case 6:
    case 8:
      return t.liveOrders.columns.deliveredToCustomer
    case 7:
      return t.liveOrders.columns.cancelled
    default:
      return t.liveOrders.columns.unknown
  }
}

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}


function useCompactLayout(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(max-width: 767px)')
    setCompact(mq.matches)
    const onChange = (event: MediaQueryListEvent) => setCompact(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return compact
}

// The history list carries one fixed pair of colours, the same on every tenant:
// the customer received it is green, and a rejected order is the error red.
// Everything else keeps exactly the colour it has today.
const HISTORY_BADGE: Partial<Record<LiveOrderStatus, string>> = {
  deliveredToCustomer: 'bg-mint-100 text-[#176B4B]',
  rejected: 'bg-error-50 text-error-700 ring-1 ring-error-200',
}

export function OrdersHistoryTable({ orders, filters, onFiltersChange, t, lang, onToast, onSelectOrder }: Props) {
  const styleFor = useStatusStyle()
  const badgeFor = (status: LiveOrderStatus) => HISTORY_BADGE[status] ?? styleFor(status).badge
  const h = t.liveOrders.history
  const compact = useCompactLayout()
  const [page, setPage] = useState(1)
  const { query, status: statusFilter, type: typeFilter, days: daysFilter } = filters
  const setFilter = <K extends keyof HistoryFilters>(key: K, value: HistoryFilters[K]) => {
    setPage(1)
    onFiltersChange({ ...filters, [key]: value })
  }

  const filtered = orders

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const visibleOrders = filtered.slice(startIndex, startIndex + PAGE_SIZE)
  const pageList = buildPageList(currentPage, totalPages)

  const handleExport = () => {
    const headers = [
      h.cols.order,
      h.cols.customer,
      h.cols.type,
      h.cols.items,
      h.cols.total,
      h.cols.payment,
      h.cols.status,
      h.cols.time,
    ]
    const rows = filtered.map((order) => [
      order.id,
      order.customer,
      t.liveOrders[order.fulfilment],
      formatItemsCell(order, lang),
      formatOrderTotal(order.total, lang),
      t.liveOrders[order.payment],
      orderStatusLabel(order, t),
      formatHistoryTimestamp(order.createdAtUtc, lang),
    ])
    const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`
    downloadCsv('nawy-orders-history.csv', csv)
    onToast(h.exported)
  }

  return (
    <section
      aria-label={t.liveOrders.tabHistory}
      className="dashboard-panel min-w-0 p-4 sm:p-5"
    >
      {/* Toolbar matching search, status, type, date range, count, and CSV export */}
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(event) => setFilter('query', event.target.value)}
          placeholder={h.searchPlaceholder}
          aria-label={h.searchPlaceholder}
          className="h-10 w-full rounded-xl border border-line bg-white px-3.5 text-xs font-medium text-ink-900 placeholder:text-stone-400 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:min-w-[210px] sm:max-w-[260px] sm:flex-1"
        />

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <select
            value={statusFilter}
            onChange={(event) => setFilter('status', event.target.value as HistoryStatusFilter)}
            aria-label={h.allStatuses}
            className="h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-700 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:w-auto"
          >
            {/* One option per status the API can return, always offered, even
                when nothing is in it right now: a filter that hides its own
                choice looks broken. */}
            <option value="all">{h.allStatuses}</option>
            <option value="new">{t.liveOrders.columns.new}</option>
            <option value="accepted">{h.accepted}</option>
            <option value="preparing">{t.liveOrders.columns.preparing}</option>
            <option value="ready">{t.liveOrders.columns.ready}</option>
            <option value="outForDelivery">{t.liveOrders.columns.outForDelivery}</option>
            <option value="received">{t.liveOrders.columns.deliveredToCustomer}</option>
            <option value="rejected">{t.liveOrders.columns.rejected}</option>
            <option value="cancelled">{t.liveOrders.columns.cancelled}</option>
          </select>

          <select
            value={typeFilter}
            onChange={(event) => setFilter('type', event.target.value as HistoryTypeFilter)}
            aria-label={h.allTypes}
            className="h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-700 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:w-auto"
          >
            <option value="all">{h.allTypes}</option>
            <option value="delivery">{t.liveOrders.delivery}</option>
            <option value="pickup">{t.liveOrders.pickup}</option>
          </select>

          <select
            value={daysFilter}
            onChange={(event) => setFilter('days', event.target.value as HistoryDaysFilter)}
            aria-label={h.allDays}
            className="col-span-2 h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink-700 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-200 sm:w-auto"
          >
            <option value="all">{h.allDays}</option>
            <option value="today">{h.today}</option>
            <option value="7">{h.last7Days}</option>
            <option value="30">{h.last30Days}</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 sm:ms-auto sm:justify-end">
          <span className="px-1 text-xs font-semibold tabular-nums text-ink-500">
            {countNoun(lang, 'orders', filtered.length)}
          </span>

          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-xs font-bold text-ink-700 transition-colors hover:border-brand-300 hover:bg-cream-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          >
            {h.exportCsv}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-cream-50/50 px-4 py-12 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-ink-400 ring-1 ring-line" aria-hidden="true">
            <SearchXIcon className="h-5 w-5" />
          </span>
          <p className="text-xs font-semibold text-ink-500">{h.empty}</p>
        </div>
      ) : (
        <>
          {compact ? (
            <ul className="space-y-3">
              {visibleOrders.map((order) => {
                return (
                  <li
                    key={order.id}
                    className="rounded-2xl border border-line bg-white p-3.5 shadow-card transition-colors hover:border-brand-200"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-2.5">
                      {onSelectOrder ? (
                        <button
                          type="button"
                          onClick={() => onSelectOrder(order)}
                          title={t.liveOrders.orderDetails}
                          className="inline-flex items-center rounded-md px-1 -mx-1 text-xs font-extrabold tabular-nums text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                        >
                          <bdi>{order.id}</bdi>
                        </button>
                      ) : (
                        <span className="text-xs font-extrabold tabular-nums text-ink-900">
                          <bdi>{order.id}</bdi>
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeFor(order.status)}`}
                      >
                        {orderStatusLabel(order, t)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-start text-sm font-bold text-ink-900">{order.customer}</p>
                        {order.phone && (
                          <p className="mt-0.5 text-start text-xs tabular-nums text-ink-500">
                            <bdi dir="ltr">{order.phone}</bdi>
                          </p>
                        )}
                      </div>
                      <p className="shrink-0 text-sm font-extrabold tabular-nums text-brand-700">
                        {formatOrderTotal(order.total, lang)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink-600">
                      <span className="inline-flex items-center rounded-lg bg-cream-50 px-2 py-1 text-ink-700 ring-1 ring-line">
                        {t.liveOrders[order.fulfilment]}
                      </span>
                      <span className="inline-flex items-center rounded-lg bg-cream-50 px-2 py-1 tabular-nums text-ink-700 ring-1 ring-line">
                        {formatItemsCell(order, lang)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-cream-50 px-2 py-1 text-ink-700 ring-1 ring-line">
                        <PaymentIcon method={order.payment} className="h-3.5 w-3.5 text-brand-600" />
                        {t.liveOrders[order.payment]}
                      </span>
                      <span className="ms-auto text-[11px] font-medium tabular-nums text-ink-500">
                        {formatHistoryTimestamp(order.createdAtUtc, lang)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line/70 [overflow-wrap:normal]">
              <table className="w-full min-w-[860px] border-separate border-spacing-0 text-start text-xs [overflow-wrap:normal]">
                <thead>
                  <tr className="bg-brand-50/90 text-ink-900">
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold first:rounded-ts-xl">
                      {h.cols.order}
                    </th>
                    <th scope="col" className="min-w-[170px] whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.customer}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.type}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.items}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.total}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.payment}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold">
                      {h.cols.status}
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 font-extrabold last:rounded-te-xl">
                      {h.cols.time}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70 bg-white">
                  {visibleOrders.map((order) => {
                        return (
                      <tr key={order.id} className="transition-colors hover:bg-cream-50/70">
                        <td className="whitespace-nowrap px-4 py-3.5 font-bold tabular-nums text-ink-900">
                          {onSelectOrder ? (
                            <button
                              type="button"
                              onClick={() => onSelectOrder(order)}
                              title={t.liveOrders.orderDetails}
                              className="inline-flex items-center rounded-md px-1 -mx-1 font-bold tabular-nums text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:text-brand-800 hover:decoration-brand-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                            >
                              <bdi>{order.id}</bdi>
                            </button>
                          ) : (
                            <bdi>{order.id}</bdi>
                          )}
                        </td>
                        <td className="min-w-[170px] whitespace-nowrap px-4 py-3.5 text-start">
                          <div className="text-start font-bold text-ink-900">{order.customer}</div>
                          {order.phone && (
                            <div className="mt-0.5 text-start text-[11px] tabular-nums text-ink-500">
                              <bdi dir="ltr">{order.phone}</bdi>
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center rounded-lg bg-cream-50 px-2.5 py-1 text-[11px] font-semibold text-ink-700 ring-1 ring-line">
                            {t.liveOrders[order.fulfilment]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-semibold tabular-nums text-ink-700">
                          {formatItemsCell(order, lang)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-extrabold tabular-nums text-brand-700">
                          {formatOrderTotal(order.total, lang)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-ink-700">
                            <PaymentIcon method={order.payment} className="h-3.5 w-3.5 text-brand-600" />
                            {t.liveOrders[order.payment]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${badgeFor(order.status)}`}
                          >
                            {orderStatusLabel(order, t)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-ink-500">
                          {formatHistoryTimestamp(order.createdAtUtc, lang)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <nav
              aria-label={t.liveOrders.tabHistory}
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
            >
              <span className="text-xs font-semibold tabular-nums text-ink-500">
                {h.showingRange(
                  startIndex + 1,
                  Math.min(startIndex + PAGE_SIZE, filtered.length),
                  filtered.length,
                )}
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-line bg-white px-3 text-xs font-bold text-ink-700 transition-colors hover:border-brand-300 hover:bg-cream-50 disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  {h.prevPage}
                </button>

                {pageList.map((entry, idx) =>
                  entry === 'ellipsis' ? (
                    <span key={`gap-${idx}`} className="px-1.5 text-xs font-bold text-ink-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      aria-label={h.pageLabel(entry)}
                      aria-current={entry === currentPage ? 'page' : undefined}
                      onClick={() => setPage(entry)}
                      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2.5 text-xs font-bold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 ${
                        entry === currentPage
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'border border-line bg-white text-ink-700 hover:border-brand-300 hover:bg-cream-50'
                      }`}
                    >
                      {entry}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-line bg-white px-3 text-xs font-bold text-ink-700 transition-colors hover:border-brand-300 hover:bg-cream-50 disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  {h.nextPage}
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
