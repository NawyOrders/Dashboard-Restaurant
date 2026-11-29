import type { AssignedBranch } from '../auth'

// Preview-only branch scope for mock builds. Never sent to a production API.
export const DEMO_BRANCHES: AssignedBranch[] = [
  { id: '00000000-0000-4000-8000-00000000d101', nameAr: 'فرع دمياط', nameEn: 'Damietta Branch' },
  { id: '00000000-0000-4000-8000-00000000d102', nameAr: 'فرع المهندسين', nameEn: 'Mohandessin Branch' },
]