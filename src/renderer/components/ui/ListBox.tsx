import React, { Children, cloneElement, isValidElement } from 'react'
import { cn } from '../../lib/cn'
import { useRovingIndex } from '../../hooks/useRovingIndex'

// --- ListBox ---

interface ListBoxProps {
  children: React.ReactNode
  label: string
  className?: string
  onSelect?: (index: number) => void
}

export function ListBox({ children, label, className = '', onSelect }: ListBoxProps) {
  const items = Children.toArray(children).filter(isValidElement)
  const { getItemProps } = useRovingIndex({
    itemCount: items.length,
    orientation: 'vertical',
    onSelect,
  })

  return (
    <div role="listbox" aria-label={label} aria-orientation="vertical" className={className}>
      {items.map((child, index) => {
        if (!isValidElement(child)) return child
        const rovingProps = getItemProps(index)
        return cloneElement(child as React.ReactElement<any>, {
          role: 'option',
          tabIndex: rovingProps.tabIndex,
          onKeyDown: rovingProps.onKeyDown,
          onFocus: rovingProps.onFocus,
          ref: rovingProps.ref,
        })
      })}
    </div>
  )
}

// --- ListItem ---

interface ListItemProps extends React.HTMLAttributes<HTMLDivElement> {
  selected?: boolean
  children: React.ReactNode
}

export const ListItem = React.forwardRef<HTMLDivElement, ListItemProps>(
  function ListItem({ selected = false, children, className = '', ...rest }, ref) {
    return (
      <div
        ref={ref}
        aria-selected={selected}
        data-selected={selected || undefined}
        className={cn(
          'transition-colors focus-ring-inset',
          selected ? 'bg-accent-subtle' : 'hover:bg-hover',
          className
        )}
        {...rest}
      >
        {children}
      </div>
    )
  }
)
