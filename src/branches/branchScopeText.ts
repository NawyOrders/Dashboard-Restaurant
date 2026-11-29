import type { Lang } from '../i18n'

export const branchScopeCopy = {
  ar: {
    label: 'الفرع',
    all: 'كل الفروع المعيّنة',
    search: 'بحث في الفروع',
    demo: 'بيانات تجريبية',
    empty: 'لا يوجد فرع معيّن لهذا الحساب',
  },
  en: {
    label: 'Branch',
    all: 'All assigned branches',
    search: 'Search branches',
    demo: 'Preview data',
    empty: 'No branch is assigned to this account',
  },
} satisfies Record<Lang, Record<string, string>>