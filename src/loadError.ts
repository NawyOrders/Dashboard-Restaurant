import { ApiError } from './api/types'
import type { Lang } from './i18n'

// A list that failed to load says why. The adapter already tells us which of
// these it was; flattening them into "could not load the data" is what makes a
// dashboard feel broken: an owner cannot tell a dead connection from a session
// that ended or a server that is down, so they retry the wrong thing.
export type LoadFailureKind =
  | 'offline'
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'rateLimited'
  | 'service'

const COPY: Record<LoadFailureKind, { en: string; ar: string }> = {
  offline: {
    en: 'There is no internet connection. Reconnect, then try again.',
    ar: 'لا يوجد اتصال بالإنترنت. أعد الاتصال ثم حاول مرة أخرى.',
  },
  network: {
    en: 'The server could not be reached. Check the connection, then try again.',
    ar: 'تعذّر الوصول إلى الخادم. تحقق من الاتصال ثم حاول مرة أخرى.',
  },
  timeout: {
    en: 'The server took too long to answer. Try again.',
    ar: 'استغرق الخادم وقتاً طويلاً للرد. حاول مرة أخرى.',
  },
  unauthorized: {
    en: 'Your session has ended. Sign in again.',
    ar: 'انتهت جلستك. سجّل الدخول من جديد.',
  },
  forbidden: {
    en: 'Your account does not have permission to see this.',
    ar: 'حسابك لا يملك صلاحية عرض هذا.',
  },
  notFound: {
    en: 'This is no longer available. It may have been deleted.',
    ar: 'هذا لم يعد متاحاً. ربما تم حذفه.',
  },
  rateLimited: {
    en: 'Too many requests in a row. Wait a moment, then try again.',
    ar: 'طلبات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.',
  },
  service: {
    en: 'The server hit a problem. Try again in a moment.',
    ar: 'حدثت مشكلة في الخادم. حاول مرة أخرى بعد قليل.',
  },
}

function kindOf(error: unknown): LoadFailureKind {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline'
  if (error instanceof ApiError) {
    if (error.code === 'network') return 'network'
    if (error.code === 'timeout') return 'timeout'
    if (error.code === 'unauthorized') return 'unauthorized'
    if (error.code === 'forbidden') return 'forbidden'
    if (error.code === 'notFound') return 'notFound'
    if (error.code === 'rateLimited') return 'rateLimited'
  }
  return 'service'
}

export function describeLoadError(error: unknown, lang: Lang): string {
  return COPY[kindOf(error)][lang]
}
