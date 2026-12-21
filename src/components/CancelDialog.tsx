import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { ERROR_FIELD } from '../feedback'

export type CancelReasonKey = 'outOfStock' | 'tooBusy' | 'customerAsked' | 'deliveryProblem' | 'other'

export type CancelDialogProps = {
  open: boolean
  title: string
  reasonLabel: string
  requiredMessage: string
  noteLabel: string
  noteHint: string
  reasons: Record<CancelReasonKey, string>
  order: string
  confirmLabel: string
  cancelLabel: string
  closeLabel: string
  busy?: boolean
  serverError?: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}

/**
 * Cancelling asks for a reason the same way rejecting does, but the reason comes
 * from a short fixed list so the history reads consistently, with a free note on
 * top for anything the list does not cover.
 */
export function CancelDialog({
  open,
  title,
  reasonLabel,
  requiredMessage,
  noteLabel,
  noteHint,
  reasons,
  order,
  confirmLabel,
  cancelLabel,
  closeLabel,
  busy = false,
  serverError = null,
  onCancel,
  onConfirm,
}: CancelDialogProps) {
  const [picked, setPicked] = useState<CancelReasonKey | ''>('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (open) return
    setPicked('')
    setNote('')
    setTouched(false)
  }, [open])

  const missing = !picked
  const error = missing && touched ? requiredMessage : serverError

  const close = () => {
    if (busy) return
    onCancel()
  }

  const submit = () => {
    setTouched(true)
    if (missing) return
    const base = reasons[picked]
    const trimmed = note.trim()
    onConfirm(trimmed ? `${base} — ${trimmed}` : base)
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
        <p className="mb-3 text-[13px] font-semibold text-ink-700">{order}</p>
        <fieldset>
          <legend className="mb-1.5 block text-sm font-bold">{reasonLabel}</legend>
          <div className="flex flex-col gap-1.5">
            {(Object.keys(reasons) as CancelReasonKey[]).map((key) => (
              <label
                key={key}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors ${
                  picked === key ? 'border-error-300 bg-error-50 text-error-700' : 'border-line bg-white text-ink-700 hover:bg-cream-50'
                }`}
              >
                <input
                  type="radio"
                  name="cancel-reason"
                  value={key}
                  checked={picked === key}
                  disabled={busy}
                  onChange={() => {
                    setPicked(key)
                    setTouched(true)
                  }}
                  className="h-4 w-4 accent-error-700"
                />
                {reasons[key]}
              </label>
            ))}
          </div>
        </fieldset>

        <label htmlFor="cancel-note" className="mb-1.5 mt-4 block text-sm font-bold">
          {noteLabel}
        </label>
        <textarea
          id="cancel-note"
          rows={2}
          value={note}
          disabled={busy}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          aria-describedby="cancel-note-hint"
          className="w-full rounded-xl border border-line-strong bg-white px-3 py-2 text-sm outline-none disabled:opacity-60"
        />
        <p id="cancel-note-hint" className="mt-1 text-[11px] text-ink-500">
          {note.length}/500 · {noteHint}
        </p>

        {error && (
          <p role="alert" className={ERROR_FIELD}>
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}
