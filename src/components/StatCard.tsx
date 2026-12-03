import type { ReactNode } from 'react'
import { ArrowDownIcon, ArrowUpIcon } from '../icons'

type Props = {
  label: string
  value: string
  suffix?: string
  delta?: string
  up?: boolean
  icon: ReactNode
  iconClass: string
  variant?: 'default' | 'hero' | 'featured'
  onClick: () => void
  detailsLabel: string
}

export function StatCard({
  label,
  value,
  suffix,
  delta,
  up,
  icon,
  iconClass,
  variant = 'default',
  onClick,
  detailsLabel,
}: Props) {
  const isHero = variant === 'hero'
  const isFeatured = variant === 'featured'

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${label} — ${detailsLabel}`}
      aria-label={`${label} — ${detailsLabel}`}
      className={`group relative flex min-w-0 flex-col items-start overflow-hidden rounded-2xl p-4 text-start transition-all duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 sm:p-5 ${
        isHero
          ? 'dashboard-kpi-hero border border-white/10 text-white'
          : isFeatured
            ? 'dashboard-panel border-brand-200/90 bg-gradient-to-br from-white via-white to-brand-50/50 hover:border-brand-300 hover:shadow-lift'
            : 'dashboard-panel hover:border-line-strong hover:shadow-lift'
      }`}
    >
      {isFeatured && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-600 via-brand-400 to-gold-400"
        />
      )}

      <span className="flex w-full items-start justify-between gap-3">
        <span
          className={`min-w-0 pt-0.5 text-xs font-semibold leading-5 ${
            isHero ? 'text-white/80' : 'text-ink-500'
          }`}
        >
          {label}
        </span>
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl [&>svg]:h-[18px] [&>svg]:w-[18px] ${
            isHero ? 'bg-white/15 text-white' : iconClass
          }`}
        >
          {icon}
        </span>
      </span>

      <span
        className={`mt-3 flex w-full flex-wrap items-baseline gap-x-1.5 gap-y-0 text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-[1.75rem] ${
          isHero ? 'text-white' : 'text-ink-900'
        }`}
      >
        <bdi>{value}</bdi>
        {suffix && (
          <span className={`text-xs font-semibold tracking-normal sm:text-[13px] ${isHero ? 'text-white/75' : 'text-ink-500'}`}>
            {suffix}
          </span>
        )}
      </span>

      {delta ? (
        <span
          className={`mt-3 inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
            isHero
              ? 'bg-white/15 text-white'
              : up
                ? 'bg-mint-100 text-[#176B4B]'
                : 'bg-brand-50 text-brand-700'
          }`}
        >
          {up ? <ArrowUpIcon className="h-3 w-3" /> : <ArrowDownIcon className="h-3 w-3" />}
          <bdi>{delta}</bdi>
        </span>
      ) : null}
    </button>
  )
}
