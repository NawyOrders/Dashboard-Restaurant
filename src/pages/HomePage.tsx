import { useContext, useEffect, useState, type ReactNode } from 'react'
import type { Api } from '../api/Api'
import { useOptionalBranchScope } from '../branches/BranchScopeProvider'
import { BrandContext } from '../brandContext'
import { loadHomeOverview } from '../homeOverview'
import { bucketDays, type HomeOverview } from '../reportsFromOrders'
import { numberLocale, statusOf } from '../orders'
import type { Lang, T } from '../i18n'
import type { OrderRow, SectionKey } from '../types'
import type { OrdersLoadState } from '../useOrders'
import { BrandLogo } from '../components/BrandLogo'
import { StatCard } from '../components/StatCard'
import { SalesChart, type ChartSeries } from '../components/SalesChart'
import { TopItems } from '../components/TopItems'
import { OrdersTable } from '../components/OrdersTable'
import { ArrowLeftIcon, ArrowRightIcon, BagIcon, ChartIcon, ClipboardIcon, CoinsIcon, SpinnerIcon, StarIcon, UsersIcon, UtensilsIcon } from '../icons'

export type HomePageProps = {
  t: T
  lang: Lang
  orders: OrderRow[]
  state: OrdersLoadState
  query: string
  brandName?: string
  brandLogoUrl?: string | null
  isMock?: boolean
  onRetry: () => void
  onViewAll: () => void
  onNavigateSection?: (key: SectionKey) => void
  onToast: (message: string, kind?: 'success' | 'error') => void
  // When given, the cards, chart and top items come from the real orders.
  api?: Api | null
  refreshKey?: number
}

type HomeStat = {
  key: string
  label: string
  value: string
  suffix?: string
  delta?: string
  up?: boolean
  icon: ReactNode
  iconClass: string
  variant?: 'default' | 'hero' | 'featured'
}

// No delta is shown until the server has a previous period to compare with
function formatDelta(value: number | null): { text: string; up: boolean } | null {
  if (value === null) return null
  return { text: `${Math.abs(value)}%`, up: value >= 0 }
}

function buildSeries(overview: HomeOverview, lang: Lang): ChartSeries {
  const locale = numberLocale(lang)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' })
  const month = bucketDays(overview.month, 7)
  return {
    week: { values: overview.week.map((d) => d.revenue), labels: overview.week.map((d) => weekday.format(d.date)) },
    month: { values: month.map((d) => d.revenue), labels: month.map((d) => dayMonth.format(d.date)) },
  }
}

export default function HomePage({
  t,
  lang,
  orders,
  state,
  query,
  brandName,
  brandLogoUrl,
  isMock = false,
  onRetry,
  onViewAll,
  onNavigateSection,
  onToast,
  api,
  refreshKey = 0,
}: HomePageProps) {
  const brand = useContext(BrandContext)
  const resolvedBrandName = brandName || brand.name
  const resolvedLogoUrl = brandLogoUrl ?? brand.logoUrl

  const branchScope = useOptionalBranchScope()
  const branchId = branchScope?.selectedBranchId ?? null
  const allowedBranchIds = branchScope?.allowedBranchIds ?? null
  const allowedKey = allowedBranchIds?.join(',') ?? '*'
  const [overview, setOverview] = useState<HomeOverview | null>(null)
  const [overviewState, setOverviewState] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    api ? 'loading' : 'idle',
  )
  useEffect(() => {
    if (!api) {
      setOverview(null)
      setOverviewState('idle')
      return undefined
    }
    const controller = new AbortController()
    setOverviewState('loading')
    loadHomeOverview(api, new Date(), controller.signal, branchId, allowedBranchIds)
      .then((data) => {
        if (controller.signal.aborted) return
        setOverview(data)
        setOverviewState('ready')
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setOverviewState('error')
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, refreshKey, branchId, allowedKey])

  const number = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: 0 })
  const real = overview !== null
  const isLoadingData = overviewState === 'loading' || (state === 'loading' && !real)
  const sales = formatDelta(real ? overview.salesDelta : null)
  const customersDelta = formatDelta(real ? overview.customersDelta : null)
  const averageDelta = formatDelta(real ? overview.averageDelta : null)
  const stats: HomeStat[] = [
    {
      key: 'salesToday',
      label: t.stats.salesToday,
      value: real ? number.format(overview.salesToday) : '0',
      suffix: t.reports.currency,
      delta: sales?.text,
      up: sales?.up,
      icon: <CoinsIcon />,
      iconClass: 'bg-brand-600 text-white',
      variant: 'hero',
    },
    {
      key: 'newOrders',
      label: t.stats.newOrders,
      value: real ? number.format(overview.newOrders) : '0',
      icon: <BagIcon />,
      iconClass: 'bg-brand-50 text-brand-600',
    },
    {
      key: 'customers',
      label: t.stats.customers ?? t.stats.employees,
      value: real ? number.format(overview.customersToday) : '0',
      delta: customersDelta?.text,
      up: customersDelta?.up,
      icon: <UsersIcon />,
      iconClass: 'bg-gold-50 text-gold-800',
    },
    {
      key: 'avgOrder',
      label: t.stats.avgOrder,
      value: real ? number.format(overview.averageToday) : '0',
      suffix: t.reports.currency,
      delta: averageDelta?.text,
      up: averageDelta?.up,
      icon: <StarIcon />,
      iconClass: 'bg-mint-100 text-[#176B4B]',
    },
  ]

  // The widget keeps its three buckets, but they are counted from the real
  // statuses: only the positive ends of the flow count as done, so a rejected
  // or cancelled order never lands in the green bucket.
  const statusCounts: Record<'new' | 'preparing' | 'done', number> = { new: 0, preparing: 0, done: 0 }
  for (const row of orders) {
    const status = statusOf(row, {})
    if (status === 'new') statusCounts.new += 1
    else if (status === 'preparing') statusCounts.preparing += 1
    else if (status === 'ready' || status === 'outForDelivery' || status === 'deliveredToCustomer') statusCounts.done += 1
  }
  // The three buckets and the bar under them must add up: an order in a status
  // the dashboard does not bucket is not counted anywhere.
  const countedOrders = statusCounts.new + statusCounts.preparing + statusCounts.done
  const totalOrders = countedOrders || 1
  const Arrow = t.dir === 'rtl' ? ArrowLeftIcon : ArrowRightIcon

  return (
    <div>
      <section className="mb-6 flex flex-col justify-between gap-4 border-b border-line/70 pb-5 lg:flex-row lg:items-end">
        <div className="flex min-w-0 items-center gap-3.5">
          {(resolvedBrandName || resolvedLogoUrl) && (
            <BrandLogo
              size="md"
              name={resolvedBrandName}
              logoUrl={resolvedLogoUrl}
              className="hidden !rounded-2xl !border-brand-200/80 ring-4 ring-brand-50 sm:grid"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {resolvedBrandName && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200/70 bg-brand-50/70 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-gold-500" aria-hidden="true" />
                  {resolvedBrandName}
                </span>
              )}
              {isMock && (
                <span className="rounded-full border border-dashed border-gold-400 bg-gold-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-gold-800">
                  {t.auth.mockTitle}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-2xl font-bold leading-snug tracking-tight text-ink-900 sm:text-[1.8rem]">
              {t.auth.welcome}
            </h1>
            <p className="mt-0.5 max-w-2xl text-[13px] text-ink-500">{t.dashboard.summary}</p>
          </div>
        </div>

        {onNavigateSection && (
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('orders')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-600 px-4 text-xs font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <ClipboardIcon className="h-3.5 w-3.5" />
              {t.liveOrders.title}
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('menu')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink-700 shadow-card transition-colors hover:border-brand-300 hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <UtensilsIcon className="h-3.5 w-3.5 text-brand-600" />
              {t.menuPage.title}
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('reports')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-xs font-semibold text-ink-700 shadow-card transition-colors hover:border-brand-300 hover:bg-cream-50 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <ChartIcon className="h-3.5 w-3.5 text-brand-600" />
              {t.reports.title}
            </button>
          </div>
        )}
      </section>

      {isLoadingData ? (
        <HomeLoadingSkeleton label={t.dashboard.loadingPage} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <StatCard
                key={stat.key}
                label={stat.label}
                value={stat.value}
                suffix={stat.suffix}
                delta={stat.delta}
                up={stat.up}
                icon={stat.icon}
                iconClass={stat.iconClass}
                variant={stat.variant}
                onClick={() => onToast(`${stat.label} — ${stat.value}${stat.suffix ? ` ${stat.suffix}` : ''}`)}
                detailsLabel={t.actions.viewDetails}
              />
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-8">
              <SalesChart t={t} series={real ? buildSeries(overview, lang) : undefined} />
            </div>
            <div className="min-w-0 xl:col-span-4">
              <TopItems t={t} items={real ? overview.topItems : undefined} onOpenDetails={() => onToast(t.topItems.subtitle)} />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-8">
              <OrdersTable
                t={t}
                orders={orders}
                statuses={{}}
                query={query}
                state={state}
                onRetry={onRetry}
                onSelect={(row) => onToast(`${t.actions.viewDetails} ${row.id}`)}
                onViewAll={onViewAll}
              />
            </div>

            <section className="dashboard-panel flex min-w-0 flex-col p-4 sm:p-5 xl:col-span-4">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600" aria-hidden="true">
                    <BagIcon className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-bold leading-snug text-ink-900 sm:text-base">{t.dashboard.queue}</h3>
                    <p className="mt-0.5 text-xs font-medium text-ink-500">{t.dashboard.queueHint}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onViewAll}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold text-brand-600 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
                >
                  {t.liveOrders.title}
                  <Arrow className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { key: 'new', dot: 'bg-brand-500', tint: 'bg-brand-50/70 border-brand-200/60', text: 'text-brand-700' },
                    { key: 'preparing', dot: 'bg-gold-500', tint: 'bg-gold-50/70 border-gold-200/70', text: 'text-gold-800' },
                    { key: 'done', dot: 'bg-mint-600', tint: 'bg-mint-100/50 border-mint-600/20', text: 'text-[#176B4B]' },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className={`rounded-xl border p-3 ${item.tint}`}>
                    <div className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} aria-hidden="true" />
                      <span className="truncate text-[11px] font-semibold text-ink-700">{t.orders.status[item.key]}</span>
                    </div>
                    <p className={`mt-2 text-xl font-bold tabular-nums ${item.text}`}>
                      {number.format(statusCounts[item.key])}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-auto pt-5">
                <div className="rounded-xl border border-line/70 bg-cream-50/70 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-500">{t.topItems.totalOrders}</span>
                    <span className="font-bold tabular-nums text-ink-900">{number.format(countedOrders)}</span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-cream-200" aria-hidden="true">
                    <span className="h-full bg-brand-600 transition-all" style={{ width: `${(statusCounts.new / totalOrders) * 100}%` }} />
                    <span className="h-full bg-gold-400 transition-all" style={{ width: `${(statusCounts.preparing / totalOrders) * 100}%` }} />
                    <span className="h-full bg-mint-600 transition-all" style={{ width: `${(statusCounts.done / totalOrders) * 100}%` }} />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function HomeLoadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-6">
      <div className="dashboard-panel flex items-center gap-3 px-4 py-3 text-sm font-semibold text-ink-700">
        <SpinnerIcon className="h-4 w-4 shrink-0 text-brand-600" />
        <span>{label}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`animate-pulse rounded-2xl border p-5 ${
              idx === 0 ? 'border-brand-600/20 bg-brand-600/15' : 'border-line bg-white shadow-card'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded-full bg-stone-200/80" />
              <div className="h-9 w-9 rounded-xl bg-stone-200/80" />
            </div>
            <div className="mt-5 h-7 w-28 rounded-lg bg-stone-200/90" />
            <div className="mt-3 h-3 w-16 rounded-full bg-stone-200/70" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="dashboard-panel h-72 animate-pulse p-5 xl:col-span-8">
          <div className="h-4 w-40 rounded-full bg-stone-200/80" />
          <div className="mt-6 h-48 rounded-xl bg-cream-100/80" />
        </div>
        <div className="dashboard-panel h-72 animate-pulse p-5 xl:col-span-4">
          <div className="h-4 w-32 rounded-full bg-stone-200/80" />
          <div className="mt-6 space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-9 rounded-xl bg-cream-100/80" />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="dashboard-panel h-60 animate-pulse p-5 xl:col-span-8">
          <div className="h-4 w-36 rounded-full bg-stone-200/80" />
          <div className="mt-5 space-y-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-11 rounded-xl bg-cream-100/80" />
            ))}
          </div>
        </div>
        <div className="dashboard-panel h-60 animate-pulse p-5 xl:col-span-4">
          <div className="h-4 w-32 rounded-full bg-stone-200/80" />
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((box) => (
              <div key={box} className="h-20 rounded-xl bg-cream-100/80" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
