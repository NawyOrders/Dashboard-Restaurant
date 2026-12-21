import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { ERROR_FIELD } from '../feedback'

export type ReasonDialogProps = {
  open: boolean
  title: string
  label: string
  hint?: string
  confirmLabel: string
  cancelLabel: string
  closeLabel: string
  requiredMessage: string
  tooLongMessage: string
  maxLength?: number
  busy?: boolean
  /** What the server said when the last attempt failed. The typed reason stays. */
  serverError?: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}

/**
 * Asks for a reason before an action that needs one (rejecting an order or a
 * payment proof). The error shows while typing, dismissing cancels the action
 * instead of doing nothing, and an empty reason is refused with a message.
 */
export function ReasonDialog({
  open,
  title,
  label,
  hint,
  confirmLabel,
  cancelLabel,
  closeLabel,
  requiredMessage,
  tooLongMessage,
  maxLength = 1000,
  busy = false,
  serverError = null,
  onCancel,
  onConfirm,
}: ReasonDialogProps) {
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)

  // Closing is what clears the field, so a reopened dialog always starts empty.
  useEffect(() => {
    if (open) return
    setReason('')
    setTouched(false)
  }, [open])

  const tooLong = reason.length > maxLength
  const empty = !reason.trim()
  // The field's own rule wins; the server's answer shows until the next attempt.
  const error = tooLong ? tooLongMessage : empty && touched ? requiredMessage : serverError

  const close = () => {
    if (busy) return
    setReason('')
    setTouched(false)
    onCancel()
  }

  const submit = () => {
    setTouched(true)
    if (empty || tooLong) return
    // The dialog keeps the typed reason until it actually closes: a request the
    // server refused must not cost the person their explanation.
    onConfirm(reason.trim())
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      closeLabel={closeLabel}
      size="sm"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="min-h-10 rounded-xl border border-line px-4 text-sm font-bold text-ink-700 hover:bg-cream-50 disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="min-h-10 rounded-xl bg-error-700 px-4 text-sm font-bold text-white hover:bg-error-600 disabled:opacity-60"
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label htmlFor="reason-dialog-field" className="mb-1.5 block text-sm font-bold">
          {label}
        </label>
        <textarea
          id="reason-dialog-field"
          rows={3}
          autoFocus
          value={reason}
          disabled={busy}
          maxLength={maxLength + 50}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'reason-dialog-error' : undefined}
          onChange={(event) => {
            setReason(event.target.value)
            setTouched(true)
          }}
          className="w-full rounded-xl border border-line-strong bg-white px-3 py-2 text-sm outline-none transition-colors aria-[invalid=true]:border-error-600 aria-[invalid=true]:bg-error-50 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-error-200 disabled:opacity-60"
        />
        {error ? (
          <p id="reason-dialog-error" role="alert" className={ERROR_FIELD}>
            {error}
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-ink-500">
            {reason.length}/{maxLength}
            {hint ? ` · ${hint}` : ''}
          </p>
        )}
      </form>
    </Modal>
  )
}
