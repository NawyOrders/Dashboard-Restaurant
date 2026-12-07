import { useId, useMemo, useState } from 'react'
import type { AssignedBranch } from '../auth'
import type { Lang } from '../i18n'
import { StoreIcon } from '../icons'
import { useOptionalBranchScope } from './BranchScopeProvider'
import { branchScopeCopy } from './branchScopeText'

const FILTER_THRESHOLD = 8

function branchName(branch: AssignedBranch, lang: Lang): string {
  return (lang === 'ar' ? branch.nameAr : branch.nameEn) || branch.name || branch.nameEn || branch.nameAr || branch.id
}

type Props = {
  lang: Lang
  variant?: 'panel' | 'sidebar' | 'topbar'
  className?: string
}

// UX context only: the backend still enforces branch authorization
export function BranchSelector({ lang, variant = 'panel', className = '' }: Props) {
  const scope = useOptionalBranchScope()
  const labelId = useId()
  const [filter, setFilter] = useState('')

  const filtered = useMemo(() => {
    if (!scope) return []
    const needle = filter.trim().toLowerCase()
    if (!needle) return scope.branches
    return scope.branches.filter((branch) =>
      [branch.name, branch.nameAr, branch.nameEn].some((name) => typeof name === 'string' && name.toLowerCase().includes(needle)),
    )
  }, [scope, filter])

  if (!scope || scope.branches.length === 0) return null
  const copy = branchScopeCopy[lang]
  const selectable = scope.branches.length > 1 || scope.canSelectAll
  const value = scope.selected ?? (scope.canSelectAll ? 'all' : scope.branches[0].id)

  const renderSelect = (selectClassName: string) => (
    <select
      value={value}
      onChange={(event) => scope.setSelected(event.target.value)}
      aria-label={copy.label}
      className={selectClassName}
    >
      {scope.canSelectAll && <option value="all">{copy.all}</option>}
      {filtered.length === 0 && <option value={value}>{copy.empty}</option>}
      {filtered.map((branch) => (
        <option key={branch.id} value={branch.id}>
          {branchName(branch, lang)}
        </option>
      ))}
    </select>
  )

  if (variant === 'topbar') {
    return (
      <div
        role="group"
        aria-labelledby={labelId}
        className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-line bg-cream-50/80 px-2 py-1 sm:gap-2 sm:px-2.5 ${className}`}
      >
        <StoreIcon className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
        <span id={labelId} className="hidden text-[11px] font-bold text-ink-500 sm:inline">
          {copy.label}
        </span>
        {selectable ? (
          renderSelect(
            'h-7 min-w-0 w-full max-w-52 truncate rounded-lg border border-line bg-white px-2 text-xs font-bold text-ink-900 transition-colors hover:border-line-strong focus:border-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 sm:w-auto sm:min-w-36 sm:px-2.5',
          )
        ) : (
          <span className="max-w-40 truncate text-xs font-bold text-ink-900 sm:max-w-44" title={branchName(scope.branches[0], lang)}>
            {branchName(scope.branches[0], lang)}
          </span>
        )}
      </div>
    )
  }

  if (variant === 'sidebar') {
    return (
      <div
        role="group"
        aria-labelledby={labelId}
        className={`flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/20 p-2.5 backdrop-blur-sm ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <StoreIcon className="h-3.5 w-3.5 shrink-0 text-gold-300" aria-hidden="true" />
            <span id={labelId} className="text-[11px] font-bold text-white/70">
              {copy.label}
            </span>
          </div>
          {scope.isDemo && (
            <span className="rounded-full bg-gold-400/20 px-2 py-0.5 text-[10px] font-bold text-gold-300">
              {copy.demo}
            </span>
          )}
        </div>
        {selectable ? (
          <>
            {scope.branches.length > FILTER_THRESHOLD && (
              <input
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={copy.search}
                aria-label={copy.search}
                className="h-8 w-full rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs text-white placeholder:text-white/50 focus:border-gold-400 focus:outline-none"
              />
            )}
            {renderSelect(
              'h-9 w-full truncate rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-bold text-white transition-colors hover:border-white/25 focus:border-gold-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400/50 [&_option]:bg-stone-900 [&_option]:text-white',
            )}
          </>
        ) : (
          <p className="truncate px-0.5 text-xs font-bold text-white/95" title={branchName(scope.branches[0], lang)}>
            {branchName(scope.branches[0], lang)}
          </p>
        )}
      </div>
    )
  }

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={`mb-5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 py-2 shadow-card ${className}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600" aria-hidden="true">
        <StoreIcon className="h-4 w-4" />
      </span>
      <span id={labelId} className="text-xs font-bold text-ink-500">
        {copy.label}
      </span>
      {selectable ? (
        <>
          {scope.branches.length > FILTER_THRESHOLD && (
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={copy.search}
              aria-label={copy.search}
              className="!min-h-9 h-9 min-w-32 rounded-xl border border-line bg-cream-50/80 px-3 text-[13px] text-ink-900 focus:border-brand-400 focus:bg-white focus:outline-none"
            />
          )}
          {renderSelect(
            '!min-h-9 h-9 min-w-40 max-w-full truncate rounded-xl border border-line bg-cream-50/80 px-3 text-[13px] font-semibold text-ink-900 focus:border-brand-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200',
          )}
        </>
      ) : (
        <span className="text-[13px] font-bold text-ink-900">{branchName(scope.branches[0], lang)}</span>
      )}
      {scope.isDemo && (
        <span className="ms-auto rounded-full bg-gold-50 px-2.5 py-0.5 text-[11px] font-bold text-gold-800">
          {copy.demo}
        </span>
      )}
    </div>
  )
}
