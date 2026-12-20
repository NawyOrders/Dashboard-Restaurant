import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import {
  FIELD_INPUT,
  FIELD_LABEL,
  FIELD_MESSAGE,
  isFieldInvalid,
  liveError,
  type Rule,
} from './core'

export type FieldProps<T extends string> = {
  label: string
  value: string
  onChange: (value: string) => void
  rules: Rule<T>[]
  /** Turns an error key into the message the user reads. */
  message: (error: T) => string
  /** Marks the field touched immediately, e.g. after a failed submit. */
  forceTouched?: boolean
  hint?: string
  /** Rendered inside the field row, e.g. a show-password button. */
  adornment?: ReactNode
  id?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'>

/**
 * One field, one behaviour: the error appears while typing, clears the moment
 * the value is valid, and shows on blur even when nothing was typed.
 */
export function Field<T extends string>({
  label,
  value,
  onChange,
  rules,
  message,
  forceTouched = false,
  hint,
  adornment,
  id,
  ...input
}: FieldProps<T>) {
  const autoId = useId()
  const fieldId = id ?? `field-${autoId}`
  const errorId = `${fieldId}-error`
  const [blurred, setBlurred] = useState(false)
  const touched = blurred || forceTouched
  const error = liveError(value, rules, touched)
  const invalid = isFieldInvalid(value, rules, touched)

  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className={FIELD_LABEL}>
        {label}
      </label>
      <div className={adornment ? 'relative' : undefined}>
        <input
          {...input}
          id={fieldId}
          value={value}
          aria-invalid={invalid}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => setBlurred(true)}
          className={FIELD_INPUT}
        />
        {adornment}
      </div>
      {error && (
        <p id={errorId} role="alert" className={FIELD_MESSAGE}>
          {message(error)}
        </p>
      )}
      {!error && hint && <p className="mt-1 text-[11px] opacity-70">{hint}</p>}
    </div>
  )
}
