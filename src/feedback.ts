// One error colour for the whole dashboard.
//
// `--c-error-*` is fixed in index.css and is never written by the tenant theme,
// unlike `--c-brand-*` which is derived from each restaurant's own primary
// colour. Anything that reports a validation problem or a failed action uses
// these tokens so the red is the same on every screen and for every tenant.
// Warnings stay gold, success stays mint.

export const ERROR_TEXT = 'text-error-600'
export const ERROR_TEXT_STRONG = 'text-error-700'
export const ERROR_FIELD = 'mt-2 text-sm leading-relaxed text-error-600'
export const ERROR_PANEL = 'rounded-xl border border-error-200 bg-error-50 px-3 py-2 text-sm font-bold text-error-700'
export const ERROR_ALERT = 'rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-medium leading-relaxed text-error-700'
export const ERROR_BANNER = 'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-semibold text-error-700'
export const ERROR_RING = 'focus-visible:ring-error-200'

// A toast carries its own kind so a failure never looks like a success.
export type ToastKind = 'success' | 'error'
export type ToastFn = (message: string, kind?: ToastKind) => void
