import { useNavigate } from 'react-router-dom'
import type { Lang } from '../i18n'
import { PageHeading } from '../components/PageHeading'
import {
  BowlIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  ClockIcon,
  CupIcon,
  ReceiptIcon,
  SlidersIcon,
  CoinsIcon,
  StarIcon,
  StoreIcon,
  UsersIcon,
  WalletIcon,
} from '../icons'
import { canOpenModule, MANAGE_MODULES } from '../manage/modules'
import { manageCopy } from '../manage/text'

// One icon per module so the cards are easy to tell apart
const MODULE_ICONS: Record<string, typeof ReceiptIcon> = {
  '/manage/offers': StarIcon,
  '/manage/daily-offers': ClockIcon,
  '/manage/loyalty': CoinsIcon,
  '/manage/branches': StoreIcon,
  '/manage/payments': WalletIcon,
  '/manage/staff': UsersIcon,
  '/manage/roles': SlidersIcon,
  '/manage/categories': ClipboardIcon,
  '/manage/menu-items': BowlIcon,
  '/manage/addons': CupIcon,
}

export default function ManagePage({ lang, dir, permissions, roles = [] }: { lang: Lang; dir: 'rtl' | 'ltr'; permissions: readonly string[]; roles?: readonly string[] }) {
  const c = manageCopy[lang]
  const navigate = useNavigate()
  const Chevron = dir === 'rtl' ? ChevronLeftIcon : ChevronRightIcon
  const visible = MANAGE_MODULES.filter((module) => canOpenModule(module, permissions, roles))
  return (
    <div>
      <PageHeading title={c.hubTitle} subtitle={c.hubSubtitle} />
      {visible.length === 0 && <p className="dashboard-panel p-6 text-center text-[13px] font-semibold text-ink-500">{c.noAccess}</p>}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((module) => {
          const Icon = MODULE_ICONS[module.path] ?? ReceiptIcon
          return (
          <li key={module.path}>
            <button
              type="button"
              onClick={() => navigate(module.path)}
              className="dashboard-panel flex w-full items-center gap-3 p-4 text-start transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-[18px] w-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold text-ink-900">{module.title(lang)}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{module.subtitle(lang)}</span>
              </span>
              <Chevron className="h-4 w-4 shrink-0 text-ink-500/70" />
            </button>
          </li>
          )
        })}
      </ul>
    </div>
  )
}
