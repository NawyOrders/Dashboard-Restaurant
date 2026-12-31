import type { Lang } from '../i18n'

export type SectionTab = { id: string; title: string }

// The tab strip shared by the pages that group several sections behind one
// navigation entry (the menu page and the offers page).
export function SectionTabs({ lang, tabs, current, label, onSelect }: {
  lang: Lang
  tabs: SectionTab[]
  current: string
  label: string
  onSelect: (id: string) => void
}) {
  if (tabs.length < 2) return null
  return (
    <nav
      aria-label={label}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-white p-1 shadow-card"
    >
      {tabs.map((tab) => {
        const isActive = current === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`min-h-9 rounded-lg px-4 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
              isActive
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-ink-500 hover:bg-cream-50 hover:text-ink-900'
            }`}
          >
            {tab.title}
          </button>
        )
      })}
    </nav>
  )
}
