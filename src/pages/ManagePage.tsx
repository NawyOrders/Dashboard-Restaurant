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
      {visible.length === 0 && <p className="dashboard-panel p-6 text-center text-sm font-semibold text-stone-500">{c.noAccess}</p>}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((module) => {
          const Icon = MODULE_ICONS[module.path] ?? ReceiptIcon
          return (
          <li key={module.path}>
            <button
              type="button"
              onClick={() => navigate(module.path)}
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-4 text-start shadow-card transition-colors hover:border-gold-300 hover:bg-cream-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold text-stone-800">{module.title(lang)}</span>
                <span className="mt-0.5 block text-xs text-stone-500">{module.subtitle(lang)}</span>
              </span>
              <Chevron className="h-4 w-4 shrink-0 text-stone-400" />
            </button>
          </li>
          )
        })}
      </ul>
    </div>
  )
}
