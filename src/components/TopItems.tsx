import type { T } from '../i18n'
import { MoreIcon, StarIcon } from '../icons'

export function TopItems({ t, onOpenDetails, items: realItems }: { t: T; onOpenDetails: () => void; items?: { name: string; count: number }[] }) {
  const { title, subtitle } = t.topItems
  const items = realItems ?? []
  const max = Math.max(...items.map((item) => item.count), 1)
  const rankedItems = [...items].sort((a, b) => b.count - a.count)

  return (
    <section dir={t.dir} className="dashboard-panel flex h-full min-w-0 flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-50 text-gold-800" aria-hidden="true">
            <StarIcon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold leading-snug text-ink-900 sm:text-base">{title}</h3>
            <p className="mt-0.5 text-xs font-medium leading-5 text-ink-500">{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenDetails}
          title={t.actions.viewDetails}
          aria-label={`${t.actions.viewDetails} — ${title}`}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-cream-50 hover:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
        >
          <MoreIcon className="h-4 w-4" />
        </button>
      </div>

      {items.length === 0 ? (
        <p className="m-auto py-12 text-[13px] font-semibold text-ink-500">{t.home.noTopItems}</p>
      ) : (
        <ol className="mt-1 flex flex-1 flex-col justify-center gap-2.5">
          {rankedItems.map((item, index) => (
            <li
              key={item.name}
              className={`min-w-0 rounded-xl border px-3.5 py-2.5 transition-colors ${
                index === 0
                  ? 'border-brand-200/80 bg-brand-50/45'
                  : 'border-line/60 bg-cream-50/40'
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg text-[11px] font-bold tabular-nums ${
                      index === 0 ? 'bg-gold-400 text-on-gold shadow-sm' : 'bg-cream-200 text-ink-700'
                    }`}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 break-words text-[13px] font-bold leading-5 text-ink-900">{item.name}</span>
                </span>
                <bdi className="shrink-0 text-[13px] font-bold tabular-nums text-ink-900">{item.count}</bdi>
              </div>
              <div aria-hidden="true" className="relative h-1.5 overflow-hidden rounded-full bg-cream-200/80">
                <div
                  className={`absolute inset-y-0 rounded-full ${
                    index === 0
                      ? 'bg-gradient-to-r from-brand-600 to-gold-400'
                      : 'bg-brand-400'
                  }`}
                  style={{ width: `${(item.count / max) * 100}%`, insetInlineStart: 0 }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
