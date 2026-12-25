import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Our scale adds names tailwind-merge doesn't know. Without this it reads
// `text-2xs` as a colour and drops it next to `text-text-muted`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['2xs', 'xs', 'sm', 'base', 'lg'] }],
      shadow: [{ shadow: ['popover', 'dialog'] }],
      z: [{ z: ['sticky', 'dialog', 'popover', 'toast', 'tooltip'] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
