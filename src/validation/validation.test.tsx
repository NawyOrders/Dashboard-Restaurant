import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Field, ERROR_PALETTE, emailError, firstError, isFieldInvalid, liveError, minLengthError, requiredError, FIELD_INPUT, FIELD_MESSAGE } from './index'

type Key = 'required' | 'invalid' | 'short'

describe('rules', () => {
  it('reports the first failing rule and nothing when the value is good', () => {
    const rules = [requiredError<Key>('required'), emailError<Key>('invalid')]
    expect(firstError('', rules)).toBe('required')
    expect(firstError('not-an-email', rules)).toBe('invalid')
    expect(firstError('mona@example.test', rules)).toBeNull()
  })

  it('applies a minimum length only when something was typed', () => {
    const rules = [minLengthError<Key>(8, 'short')]
    expect(liveError('', rules, false)).toBeNull()
    expect(liveError('abc', rules, false)).toBe('short')
    expect(liveError('abcdefgh', rules, false)).toBeNull()
  })
})

describe('live visibility', () => {
  const rules = [emailError<Key>('invalid')]

  it('shows the error while typing, before the field is left', () => {
    expect(liveError('mona@', rules, false)).toBe('invalid')
  })

  it('clears the moment the value becomes valid', () => {
    expect(liveError('mona@example.test', rules, false)).toBeNull()
    expect(isFieldInvalid('mona@example.test', rules, false)).toBe(false)
  })

  it('keeps an untouched empty field quiet, and shows the required error after blur', () => {
    const required = [requiredError<Key>('required')]
    expect(liveError('', required, false)).toBeNull()
    expect(liveError('', required, true)).toBe('required')
  })
})

describe('the error palette is fixed, not themed', () => {
  it('uses the standard error red with a CSS-variable fallback, never a brand variable', () => {
    expect(ERROR_PALETTE[600]).toBe('#DC2626')
    expect(ERROR_PALETTE[50]).toBe('#FEF2F2')
    expect(FIELD_INPUT).toContain('var(--c-error-600,#DC2626)')
    expect(FIELD_MESSAGE).toContain('var(--c-error-600,#DC2626)')
    expect(FIELD_INPUT).not.toMatch(/--c-brand|--c-primary/)
    expect(FIELD_MESSAGE).not.toMatch(/--c-brand|--c-primary/)
  })

  it('looks the same whatever the host theme sets the brand variables to', () => {
    const { container, rerender } = render(<Field label="Email" value="mona@" onChange={() => {}} rules={[emailError<Key>('invalid')]} message={(key) => key} />)
    const before = screen.getByRole('textbox').className
    document.documentElement.style.setProperty('--c-brand-600', '31 122 61')
    rerender(<Field label="Email" value="mona@" onChange={() => {}} rules={[emailError<Key>('invalid')]} message={(key) => key} />)
    expect(screen.getByRole('textbox').className).toBe(before)
    expect(container.querySelector('[role="alert"]')?.className).toContain('var(--c-error-600,#DC2626)')
    document.documentElement.style.removeProperty('--c-brand-600')
  })
})

describe('Field', () => {
  function mount(value: string, rules = [emailError<Key>('invalid')]) {
    const user = userEvent.setup()
    let current = value
    const Wrapper = () => {
      const [v, setV] = useState(value)
      current = v
      return <Field label="Email" value={v} onChange={setV} rules={rules} message={(key) => `msg:${key}`} />
    }
    render(<Wrapper />)
    return { user, get value() { return current } }
  }

  it('shows the message mid-typing and clears it when fixed', async () => {
    const { user } = mount('')
    const input = screen.getByLabelText('Email')
    await user.type(input, 'mona@')
    expect(await screen.findByRole('alert')).toHaveTextContent('msg:invalid')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    await user.type(input, 'example.test')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'false')
  })

  it('shows the required error once the field is left', async () => {
    const { user } = mount('', [requiredError<Key>('required')])
    const input = screen.getByLabelText('Email')
    await user.click(input)
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('msg:required')
  })

  it('marks the field on demand after a failed submit', () => {
    render(<Field label="Email" value="" onChange={() => {}} rules={[requiredError<Key>('required')]} message={(key) => `msg:${key}`} forceTouched />)
    expect(screen.getByRole('alert')).toHaveTextContent('msg:required')
  })
})
