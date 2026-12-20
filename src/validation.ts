// Live field validation.
//
// One pattern for every form: a rule returns an error key or null, `liveError`
// decides whether that error is visible right now, and the field wrapper paints
// it with the fixed error palette. The error appears while the user types and
// clears the moment the value becomes valid, so nobody has to submit to find
// out a field is wrong.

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
 * been left (blurred). An untouched, empty field stays quiet so a fresh form is
 * not a wall of red, but a submit marks every field touched and shows them all.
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

// The one input treatment: the error palette is fixed, so the field looks the
// same on every screen and for every tenant.
export const FIELD_INPUT =
  'block min-h-14 w-full min-w-0 rounded-xl border border-line-strong bg-white px-4 py-3 text-start text-base text-ink-900 outline-none motion-safe:transition-colors hover:border-ink-500/60 focus-visible:border-brand-600 focus-visible:ring-2 focus-visible:ring-brand-600/25 disabled:cursor-wait disabled:bg-cream-100 disabled:text-ink-500 aria-[invalid=true]:border-error-600 aria-[invalid=true]:bg-error-50 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-error-200 aria-[invalid=true]:focus-visible:ring-error-200'
export const FIELD_MESSAGE = 'mt-2 flex items-start gap-1.5 text-sm leading-relaxed text-error-600'
