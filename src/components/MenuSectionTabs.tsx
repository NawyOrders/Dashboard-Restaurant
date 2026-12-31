import { canAny } from '../authz'
import type { Lang } from '../i18n'
import { MANAGE_MODULES } from '../manage/modules'
import { SectionTabs } from './SectionTabs'

// The three pages that make up menu management
export const MENU_SECTION_PATHS = ['/manage/menu-items', '/manage/categories', '/manage/addons'] as const

type Props = {
  lang: Lang
  permissions: readonly string[]
  currentPath: string
  onNavigate: (path: string) => void
  label: string
}

export function MenuSectionTabs({ lang, permissions, currentPath, onNavigate, label }: Props) {
  const tabs = MENU_SECTION_PATHS.flatMap((path) => {
    const module = MANAGE_MODULES.find((item) => item.path === path)
    return module && canAny(permissions, ...module.permissions) ? [{ id: path, title: module.title(lang) }] : []
  })
  return <SectionTabs lang={lang} tabs={tabs} current={currentPath} label={label} onSelect={onNavigate} />
}
