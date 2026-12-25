import { useState } from 'react'
import { Select } from '@renderer/components/ui'
import { THEMES } from '@shared/themes'
import { applyTheme, currentTheme } from '../theme'

export function ThemePicker() {
  const [theme, setTheme] = useState(currentTheme().name)
  return (
    <Select
      aria-label="Theme"
      className="w-44"
      value={theme}
      onChange={(e) => {
        applyTheme(e.target.value)
        setTheme(currentTheme().name)
      }}
    >
      {THEMES.map(({ name, label }) => (
        <option key={name} value={name}>
          {label}
        </option>
      ))}
    </Select>
  )
}
