import { useState } from 'react'
import { EyeIcon } from '../icons'

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  disabled?: boolean
  ariaInvalid?: boolean
  dir: 'rtl' | 'ltr'
  showLabel: string
  hideLabel: string
  className: string
  buttonClassName?: string
}

/** Password input with an accessible eye button to toggle visibility. */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  disabled = false,
  ariaInvalid,
  dir,
  showLabel,
  hideLabel,
  className,
  buttonClassName = 'h-9 w-9',
}: Props) {
  const [visible, setVisible] = useState(false)
  const label = visible ? hideLabel : showLabel

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        dir="ltr"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={ariaInvalid}
        className={`${className} ${dir === 'rtl' ? '!pl-12 !pr-3.5' : '!pl-3.5 !pr-12'}`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        disabled={disabled}
        aria-label={label}
        title={label}
        aria-controls={id}
        aria-pressed={visible}
        className={`absolute end-1 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-cream-50 hover:text-brand-600 aria-pressed:bg-cream-50 aria-pressed:text-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 disabled:opacity-50 ${buttonClassName}`}
      >
        <span aria-hidden="true">
          <EyeIcon className="h-4 w-4" />
        </span>
      </button>
    </div>
  )
}
