// Live field validation: the framework-free core.
//
// Nothing in this file knows about a particular app, theme or store. Copy the
// `validation/` folder into any React project and it works; the only styling it
// contributes is the fixed error palette below, which uses CSS-variable
// fallbacks so it does not depend on any Tailwind theme being configured.

export type Rule<T extends string = string> = (value: string) => T | null

export function requiredError<T extends string>(message: T): Rule<T> {
  return (value) => (value.trim() ? null : message)
}

// Deliberately loose: it catches a missing @ or domain without rejecting the
// addresses real people type. The server stays the authority on deliverability.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function emailError<T extends string>(message: T): Rule<T> {
  return (value) => (value.trim() && !EMAIL.test(value.trim()) ? message : null)
}

export function minLengthError<T extends string>(length: number, message: T): Rule<T> {
  return (value) => (value.length > 0 && value.length < length ? message : null)
}

export function firstError<T extends string>(value: string, rules: Rule<T>[]): T | null {
  for (const rule of rules) {
    const error = rule(value)
    if (error) return error
  }
  return null
}

/**
 * The error to show right now.
 *
 * Visible as soon as the field has content that is wrong, or as soon as it has
 * been left (blurred). An untouched, empty field stays quiet, so a fresh form is
 * not a wall of red; a submit marks every field touched and shows them all.
 */
export function liveError<T extends string>(
  value: string,
  rules: Rule<T>[],
  touched: boolean,
): T | null {
  const error = firstError(value, rules)
  if (!error) return null
  if (touched) return error
  return value.trim() ? error : null
}

/** True while the field is wrong and the error is showing. */
export function isFieldInvalid<T extends string>(
  value: string,
  rules: Rule<T>[],
  touched: boolean,
): boolean {
  return liveError(value, rules, touched) !== null
}

/**
 * The one error palette. A host app can override these variables, but it never
 * has to: the fallbacks are the standard error red, so an error looks like an
 * error in a project with no theme at all.
 */
export const ERROR_PALETTE = {
  50: '#FEF2F2',
  100: '#FEE2E2',
  200: '#FECACA',
  300: '#FCA5A5',
  600: '#DC2626',
  700: '#B91C1C',
} as const

export const errorColor = (shade: keyof typeof ERROR_PALETTE) =>
  `var(--c-error-${shade}, ${ERROR_PALETTE[shade]})`

// Tailwind arbitrary values, so the classes survive without any theme config.
export const FIELD_INPUT =
  'block w-full min-w-0 rounded-xl border border-[color:var(--c-line-strong,#D9C9B5)] bg-white px-4 py-3 text-start text-base outline-none transition-colors ' +
  'aria-[invalid=true]:border-[color:var(--c-error-600,#DC2626)] aria-[invalid=true]:bg-[color:var(--c-error-50,#FEF2F2)] ' +
  'aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-[color:var(--c-error-200,#FECACA)]'

export const FIELD_MESSAGE =
  'mt-2 flex items-start gap-1.5 text-sm leading-relaxed text-[color:var(--c-error-600,#DC2626)]'

export const FIELD_LABEL = 'mb-2 block text-sm font-bold'
