import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TimeWheelPicker } from './TimeWheelPicker'

describe('TimeWheelPicker', () => {
  it('opens the wheel on clicking any part of the field without allowing keyboard typing', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()

    render(<TimeWheelPicker value="11:00" onChange={onChange} ariaLabel="Monday Opens" lang="en" />)

    const trigger = screen.getByRole('button', { name: 'Monday Opens' })
    expect(trigger).toHaveTextContent('11:00 AM')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    await user.click(trigger)
    const wheel = screen.getByRole('dialog', { name: 'Monday Opens' })
    expect(wheel).toBeVisible()

    await user.click(within(within(wheel).getByRole('listbox', { name: 'Hour' })).getByRole('option', { name: '04' }))
    expect(onChange).toHaveBeenLastCalledWith('04:00')

    await user.click(within(within(wheel).getByRole('listbox', { name: 'Minute' })).getByRole('option', { name: '30' }))
    expect(onChange).toHaveBeenLastCalledWith('11:30')

    await user.click(within(within(wheel).getByRole('listbox', { name: 'Period' })).getByRole('option', { name: 'PM' }))
    expect(onChange).toHaveBeenLastCalledWith('23:00')

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Monday Opens' })).not.toBeInTheDocument()
  })

  it('formats and converts Arabic AM/PM labels cleanly', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()

    render(<TimeWheelPicker value="16:05" onChange={onChange} ariaLabel="الاثنين يفتح" lang="ar" />)

    const trigger = screen.getByRole('button', { name: 'الاثنين يفتح' })
    expect(trigger).toHaveTextContent('04:05 م')

    await user.click(trigger)
    const wheel = screen.getByRole('dialog', { name: 'الاثنين يفتح' })
    await user.click(within(within(wheel).getByRole('listbox', { name: 'الفترة' })).getByRole('option', { name: 'ص' }))
    expect(onChange).toHaveBeenLastCalledWith('04:05')
  })
})
