import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Field, NumberInput, SearchInput, Select, TextInput } from '../../../../src/renderer/components/ui'

describe('Field', () => {
  it('ties the control to its label and hint', () => {
    render(
      <Field label="Name" hint="Lower case">
        {(ids) => <TextInput {...ids} />}
      </Field>
    )
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Lower case')
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid')
  })

  it('shows the error in place of the hint and marks the control invalid', () => {
    render(
      <Field label="Name" hint="Lower case" error="Already taken">
        {(ids) => <TextInput {...ids} />}
      </Field>
    )
    expect(screen.getByLabelText('Name')).toBeInvalid()
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Already taken')
    expect(screen.queryByText('Lower case')).not.toBeInTheDocument()
  })

  it('describes nothing when there is neither hint nor error', () => {
    render(<Field label="Name">{(ids) => <TextInput {...ids} />}</Field>)
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-describedby')
  })
})

describe('Select and SearchInput', () => {
  it('reports the picked option', async () => {
    const onChange = vi.fn()
    render(
      <Select aria-label="Sort" defaultValue="new" onChange={(e) => onChange(e.target.value)}>
        <option value="new">Newest</option>
        <option value="old">Oldest</option>
      </Select>
    )
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'Oldest')
    expect(onChange).toHaveBeenCalledWith('old')
  })

  it('passes input props through to the search field', async () => {
    const onChange = vi.fn()
    render(<SearchInput aria-label="Search files" onChange={onChange} />)
    await userEvent.type(screen.getByLabelText('Search files'), 'ab')
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})

describe('NumberInput', () => {
  function setup(props: { step?: number } = {}) {
    const onChange = vi.fn()
    function Host() {
      const [value, setValue] = useState(5)
      return (
        <NumberInput
          aria-label="Rounds"
          min={2}
          max={20}
          value={value}
          onChange={(v) => {
            setValue(v)
            onChange(v)
          }}
          {...props}
        />
      )
    }
    render(<Host />)
    return { onChange, input: screen.getByLabelText('Rounds') }
  }

  it('can be emptied and retyped without the value jumping to the minimum', async () => {
    const { onChange, input } = setup()
    await userEvent.clear(input)
    expect(input).toHaveDisplayValue('')
    await userEvent.type(input, '12')
    // 1 is below the minimum, so it is never reported on the way to 12.
    expect(onChange.mock.calls).toEqual([[12]])
  })

  it('clamps an out-of-range number on blur', async () => {
    const { onChange, input } = setup()
    await userEvent.clear(input)
    await userEvent.type(input, '99')
    await userEvent.tab()
    expect(onChange).toHaveBeenLastCalledWith(20)
    expect(input).toHaveDisplayValue('20')
  })

  it('goes back to the last value when left empty', async () => {
    const { onChange, input } = setup()
    await userEvent.clear(input)
    await userEvent.tab()
    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveDisplayValue('5')
  })

  it('keeps whole numbers whole, unless the step is fractional', async () => {
    const whole = setup()
    await userEvent.clear(whole.input)
    await userEvent.type(whole.input, '2.6')
    await userEvent.tab()
    expect(whole.onChange).toHaveBeenLastCalledWith(3)
  })

  it('accepts fractions when the step has one', async () => {
    const { onChange, input } = setup({ step: 0.5 })
    await userEvent.clear(input)
    await userEvent.type(input, '2.5')
    expect(onChange).toHaveBeenLastCalledWith(2.5)
  })
})
