import React from 'react'
import { Field, TextInput } from './Field'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
}

/** A labelled text input: Field and TextInput in one, for forms. */
export function Input({ label, hint, error, className, ...rest }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(ids) => <TextInput {...ids} {...rest} />}
    </Field>
  )
}
