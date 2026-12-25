import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Field, NumberInput, SearchInput, Select, TextArea, TextInput } from './Field'

const meta: Meta = { title: 'UI/Field', parameters: { layout: 'centered' } }
export default meta

export const Controls: StoryObj = {
  render: function Controls() {
    const [rounds, setRounds] = useState(5)
    return (
      <div className="flex w-80 flex-col gap-4">
        <SearchInput placeholder="Search files" aria-label="Search files" />
        <Field label="Session name" hint="Used for the branch too">
          {(ids) => <TextInput {...ids} placeholder="fix-auth-bug" />}
        </Field>
        <Field label="Session name" error="Name must be a valid git branch segment">
          {(ids) => <TextInput {...ids} defaultValue="invalid name!" />}
        </Field>
        <Field label="Model">
          {(ids) => (
            <Select {...ids}>
              <option>Opus</option>
              <option>Fable</option>
            </Select>
          )}
        </Field>
        <Field label="Rounds" hint="Between 1 and 20">
          {(ids) => <NumberInput {...ids} min={1} max={20} value={rounds} onChange={setRounds} />}
        </Field>
        <Field label="Prompt">
          {(ids) => <TextArea {...ids} rows={3} defaultValue="Review the diff and list what would break." />}
        </Field>
        <TextInput aria-label="Disabled" disabled value="Disabled" readOnly />
      </div>
    )
  },
}
