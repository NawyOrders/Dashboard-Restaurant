import type { Lang } from './i18n'
import { formatNumber } from './orders'

/**
 * Count forms for the nouns the dashboard prints next to a number.
 *
 * Arabic has six CLDR categories (zero, one, two, few, many, other) and the
 * noun changes shape in each, so a plain `${count} ${noun}` reads wrong for
 * every count outside 3..10. English only needs singular and plural.
 */
export type CountForms = {
  zero: string
  one: string
  two: string
  few: string
  many: string
  other: string
}

export type CountNoun = 'items' | 'orders' | 'staff' | 'permissions' | 'minutes' | 'hours' | 'days'

const FORMS: Record<CountNoun, Record<Lang, CountForms>> = {
  items: {
    ar: { zero: 'لا أصناف', one: 'صنف واحد', two: 'صنفان', few: 'أصناف', many: 'صنفاً', other: 'صنف' },
    en: { zero: 'items', one: 'item', two: 'items', few: 'items', many: 'items', other: 'items' },
  },
  orders: {
    ar: { zero: 'لا طلبات', one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلباً', other: 'طلب' },
    en: { zero: 'orders', one: 'order', two: 'orders', few: 'orders', many: 'orders', other: 'orders' },
  },
  staff: {
    ar: { zero: 'لا موظفين', one: 'موظف واحد', two: 'موظفان', few: 'موظفون', many: 'موظفاً', other: 'موظف' },
    en: { zero: 'staff', one: 'staff member', two: 'staff members', few: 'staff members', many: 'staff members', other: 'staff members' },
  },
  minutes: {
    ar: { zero: 'لا دقائق', one: 'دقيقة واحدة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' },
    en: { zero: 'minutes', one: 'minute', two: 'minutes', few: 'minutes', many: 'minutes', other: 'minutes' },
  },
  hours: {
    ar: { zero: 'لا ساعات', one: 'ساعة واحدة', two: 'ساعتان', few: 'ساعات', many: 'ساعة', other: 'ساعة' },
    en: { zero: 'hours', one: 'hour', two: 'hours', few: 'hours', many: 'hours', other: 'hours' },
  },
  days: {
    ar: { zero: 'لا أيام', one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يوماً', other: 'يوم' },
    en: { zero: 'days', one: 'day', two: 'days', few: 'days', many: 'days', other: 'days' },
  },
  permissions: {
    ar: { zero: 'لا صلاحيات', one: 'صلاحية واحدة', two: 'صلاحيتان', few: 'صلاحيات', many: 'صلاحية', other: 'صلاحية' },
    en: { zero: 'permissions', one: 'permission', two: 'permissions', few: 'permissions', many: 'permissions', other: 'permissions' },
  },
}

const arabicPlural = new Intl.PluralRules('ar')

/**
 * "1 صنف واحد" is never right, so Arabic answers with the whole phrase:
 * "صنف واحد", "صنفان", "لا أصناف", "3 أصناف", "11 صنفاً", "100 صنف".
 * English keeps the number and picks singular or plural.
 */
export function countNoun(lang: Lang, noun: CountNoun, count: number): string {
  const value = Math.abs(Math.trunc(Number.isFinite(count) ? count : 0))
  const forms = FORMS[noun][lang]

  if (lang === 'ar') {
    const category = arabicPlural.select(value)
    if (category === 'zero') return forms.zero
    if (category === 'one') return forms.one
    if (category === 'two') return forms.two
    const word = category === 'few' ? forms.few : category === 'many' ? forms.many : forms.other
    return `${formatNumber(value, lang)} ${word}`
  }

  const word = value === 1 ? forms.one : forms.other
  return `${formatNumber(value, lang)} ${word}`
}
