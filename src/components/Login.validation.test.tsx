import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Login } from './Login'
import { translations } from '../i18n'
import { emailError, firstError, isFieldInvalid, liveError, minLengthError, requiredError } from '../validation'

const ar = translations.ar

type Key = 'required' | 'invalid' | 'short'

describe('live validation rules', () => {
  it('reports the first failing rule and nothing when the value is good', () => {
    const rules = [requiredError<Key>('required'), emailError<Key>('invalid')]
    expect(firstError('', rules)).toBe('required')
    expect(firstError('not-an-email', rules)).toBe('invalid')
    expect(firstError('mona@example.test', rules)).toBeNull()
  })

  it('shows an error while typing, before the field is left', () => {
    const rules = [emailError<Key>('invalid')]
    // Untouched and empty: quiet, a fresh form is not a wall of red
    expect(liveError('', rules, false)).toBeNull()
    // Untouched but wrong content: already visible
    expect(liveError('mona@', rules, false)).toBe('invalid')
    // Fixed: gone immediately, no submit needed
    expect(liveError('mona@example.test', rules, false)).toBeNull()
  })

  it('shows the required error only once the field was left, or after a submit', () => {
    const rules = [requiredError<Key>('required')]
    expect(liveError('', rules, false)).toBeNull()
    expect(liveError('', rules, true)).toBe('required')
    expect(isFieldInvalid('', rules, true)).toBe(true)
    expect(isFieldInvalid('ok', rules, true)).toBe(false)
  })

  it('applies a minimum length only when something was typed', () => {
    const rules = [minLengthError<Key>(8, 'short')]
    expect(liveError('', rules, false)).toBeNull()
    expect(liveError('abc', rules, false)).toBe('short')
    expect(liveError('abcdefgh', rules, false)).toBeNull()
  })
})

describe('login field validation', () => {
  function mount() {
    const onSuccess = vi.fn()
    render(<Login t={ar} langToggle={ar.nav.langToggle} onToggleLang={() => {}} onSuccess={onSuccess} />)
    return { onSuccess, user: userEvent.setup() }
  }

  it('shows the email error while typing and clears it as soon as the address is valid', async () => {
    const { user } = mount()
    const email = screen.getByLabelText(ar.auth.email)

    await user.type(email, 'mona@')
    // No submit: the message is already there and the field is marked invalid
    expect(await screen.findByText(ar.auth.emailInvalid)).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')

    await user.type(email, 'example.test')
    expect(screen.queryByText(ar.auth.emailInvalid)).not.toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'false')
  })

  it('shows the required error when an empty field is left', async () => {
    const { user } = mount()
    const email = screen.getByLabelText(ar.auth.email)
    await user.click(email)
    await user.tab()
    expect(await screen.findByText(ar.auth.emailRequired)).toBeInTheDocument()
  })

  it('marks every field on submit and focuses the first one that is wrong', async () => {
    const { user, onSuccess } = mount()
    await user.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(await screen.findByText(ar.auth.emailRequired)).toBeInTheDocument()
    expect(screen.getByText(ar.auth.passwordRequired)).toBeInTheDocument()
    expect(screen.getByLabelText(ar.auth.email)).toHaveFocus()
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('keeps a typed password error quiet until it is submitted', async () => {
    const { user } = mount()
    const password = screen.getByLabelText(ar.auth.password)
    // Typing then clearing leaves the field empty and untouched by blur
    await user.type(password, 'a')
    await user.clear(password)
    expect(screen.queryByText(ar.auth.passwordRequired)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: ar.auth.submit }))
    expect(await screen.findByText(ar.auth.passwordRequired)).toBeInTheDocument()
  })
})
