import React, { Children, cloneElement, isValidElement } from 'react'
import { cn } from '../../lib/cn'
import { useRovingIndex } from '../../hooks/useRovingIndex'

interface ListBoxProps {
  children: React.ReactNode
  label: string
  className?: string
  onSelect?: (index: number) => void
}

/** A list of rows you move through with the arrow keys and pick with Enter. */
export function ListBox({ children, label, className, onSelect }: ListBoxProps) {
  const items = Children.toArray(children).filter(isValidElement<React.ComponentPropsWithRef<'div'>>)
  const { getItemProps } = useRovingIndex({
    itemCount: items.length,
    orientation: 'vertical',
    onSelect,
  })

  return (
    <div role="listbox" aria-label={label} aria-orientation="vertical" className={className}>
      {items.map((child, index) => {
        const rovingProps = getItemProps(index)
        return cloneElement(child, {
          role: 'option',
          tabIndex: rovingProps.tabIndex,
          // Keys pressed in a control inside the row belong to that control.
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.target === e.currentTarget) rovingProps.onKeyDown(e)
          },
          onFocus: rovingProps.onFocus,
          ref: rovingProps.ref,
        })
      })}
    </div>
  )
}

interface ListItemProps extends React.HTMLAttributes<HTMLDivElement> {
  selected?: boolean
  children: React.ReactNode
}

export const ListItem = React.forwardRef<HTMLDivElement, ListItemProps>(
  function ListItem({ selected = false, children, className, ...rest }, ref) {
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
