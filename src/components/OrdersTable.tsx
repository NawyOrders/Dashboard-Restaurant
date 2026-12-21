import type { T } from '../i18n'
import type { LiveOrderStatus, OrderRow } from '../types'
import { statusOf } from '../orders'
import { StatusBadge } from './StatusBadge'
import { ArrowLeftIcon, ArrowRightIcon, ClipboardIcon, SearchXIcon } from '../icons'

type Props = {
  t: T
  orders: OrderRow[]
  statuses: Record<string, LiveOrderStatus>
  query: string
  state?: 'loading' | 'ready' | 'error'
  onRetry?: () => void
  onSelect: (order: OrderRow) => void
  onViewAll: () => void
}

export function OrdersTable({
  t,
  orders,
  statuses,
  query,
  state = 'ready',
  onRetry,
  onSelect,
  onViewAll,
}: Props) {
  const { title, viewAll, cols } = t.orders
  const isRtl = t.dir === 'rtl'
  const Arrow = isRtl ? ArrowLeftIcon : ArrowRightIcon
  const queryActive = query.trim().length > 0
  const visibleOrders = orders.slice(0, 7)

  return (
    <section dir={t.dir} className="dashboard-panel min-w-0 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600" aria-hidden="true">
            <ClipboardIcon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold leading-snug text-ink-900 sm:text-base">{title}</h3>
            {queryActive && (
              <p className="mt-0.5 text-xs font-medium text-ink-500">
                {orders.length} {t.search.results}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          title={`${viewAll} — ${title}`}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-brand-600 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
        >
          {viewAll}
          <Arrow className="h-3.5 w-3.5" />
        </button>
      </div>

      {state === 'loading' ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-3">
          <p className="text-[13px] font-semibold text-ink-500">{t.orders.loading}</p>
          <ul aria-hidden="true" className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4].map((index) => (
              <li key={index} className="h-11 animate-pulse rounded-xl bg-cream-100 motion-reduce:animate-none" />
            ))}
          </ul>
        </div>
      ) : state === 'error' ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-cream-50 px-4 py-6">
          <p className="text-[13px] font-bold text-ink-900">{t.orders.loadError}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-9 items-center rounded-xl bg-brand-600 px-4 text-xs font-bold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            >
              {t.orders.retry}
            </button>
          )}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-cream-50/70 px-4 py-10 text-center">
          <SearchXIcon className="mb-1 h-8 w-8 text-ink-500/60" />
          <p className="text-[13px] font-bold text-ink-900">{queryActive ? t.search.empty : t.liveOrders.empty}</p>
          {queryActive && <p className="max-w-xs text-xs leading-5 text-ink-500">{t.search.emptyHint}</p>}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11px] text-ink-500">
                  <th scope="col" className="py-2.5 pe-4 ps-2 text-start font-bold">{cols.id}</th>
                  <th scope="col" className="py-2.5 pe-4 text-start font-bold">{cols.customer}</th>
                  <th scope="col" className="py-2.5 pe-4 text-start font-bold">{cols.items}</th>
                  <th scope="col" className="py-2.5 pe-4 text-start font-bold">{cols.total}</th>
                  <th scope="col" className="px-2 py-2.5 text-start font-bold">{cols.status}</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map((row) => {
                  const current = statusOf(row, statuses)
                  return (
                    <tr key={row.id} className="border-b border-line/60 transition-colors last:border-0 hover:bg-cream-50/70">
                      <td className="whitespace-nowrap py-3 pe-4 ps-2">
                        <button
                          type="button"
                          onClick={() => onSelect(row)}
                          title={`${t.actions.viewDetails} ${row.id}`}
                          className="block font-bold tabular-nums text-ink-900 transition-colors hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                        >
                          {row.id}
                        </button>
                        <span className="mt-0.5 block text-[11px] font-medium tabular-nums text-ink-500">{row.time}</span>
                      </td>
                      <td className="py-3 pe-4 font-semibold leading-5 text-ink-900">
                        <span className="inline-flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700"
                          >
                            {row.customer.trim().charAt(0) || '#'}
                          </span>
                          <span>{row.customer}</span>
                        </span>
                      </td>
                      <td className="py-3 pe-4 text-xs leading-5 text-ink-500">{row.items}</td>
                      <td className="whitespace-nowrap py-3 pe-4 font-bold tabular-nums text-ink-900">
                        <bdi>{row.total}</bdi>
                      </td>
                      <td className="px-2 py-3">
                        <StatusBadge status={current} label={t.liveOrders.columns[current]} size="xs" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-2 md:hidden">
            {visibleOrders.map((row) => {
              const current = statusOf(row, statuses)
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(row)}
                    title={`${t.actions.viewDetails} ${row.id}`}
                    className="group flex w-full min-w-0 flex-col rounded-xl border border-line bg-white p-3.5 text-start transition-colors hover:border-line-strong hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                  >
                    <span className="flex w-full flex-wrap items-center justify-between gap-2">
                      <bdi className="text-[13px] font-bold tabular-nums text-ink-900">{row.id}</bdi>
                      <StatusBadge status={current} label={t.liveOrders.columns[current]} size="xs" />
                    </span>
                    <span className="mt-1.5 block w-full break-words text-[13px] font-semibold leading-5 text-ink-900">{row.customer}</span>
                    <span className="mt-0.5 block w-full break-words text-xs leading-5 text-ink-500">{row.items}</span>
                    <span className="mt-2 flex w-full items-center justify-between gap-2 border-t border-dashed border-line pt-2">
                      <span className="text-[11px] font-semibold tabular-nums text-ink-500">{row.time}</span>
                      <bdi className="text-sm font-bold tabular-nums text-ink-900">{row.total}</bdi>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
