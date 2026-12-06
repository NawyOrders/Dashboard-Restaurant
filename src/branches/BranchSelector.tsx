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
  className?: string
}

// UX context only: the backend still enforces branch authorization
export function BranchSelector({ lang, className = '' }: Props) {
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
          <select
            value={value}
            onChange={(event) => scope.setSelected(event.target.value)}
            aria-label={copy.label}
            className="!min-h-9 h-9 min-w-40 max-w-full truncate rounded-xl border border-line bg-cream-50/80 px-3 text-[13px] font-semibold text-ink-900 focus:border-brand-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
          >
            {scope.canSelectAll && <option value="all">{copy.all}</option>}
            {filtered.length === 0 && <option value={value}>{copy.empty}</option>}
            {filtered.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branchName(branch, lang)}
              </option>
            ))}
          </select>
        </>
      ) : (
        <span className="text-[13px] font-bold text-ink-900">{branchName(scope.branches[0], lang)}</span>
      )}
      {scope.isDemo && (
        <span className="ms-auto rounded-md bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-gold-800">{copy.demo}</span>
      )}
    </div>
  )
}