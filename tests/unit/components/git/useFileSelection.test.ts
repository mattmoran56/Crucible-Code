import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useFileSelection } from '../../../../src/renderer/components/git/useFileSelection'

const plain = { metaKey: false, ctrlKey: false, shiftKey: false }
const cmd = { ...plain, metaKey: true }
const shift = { ...plain, shiftKey: true }

const setup = (multiple = true) =>
  renderHook(
    ({ paths }) => {
      const [active, show] = useState<string | null>('a')
      return { active, ...useFileSelection({ paths, active, show, multiple }) }
    },
    { initialProps: { paths: ['a', 'b', 'c', 'd'] } }
  )

describe('useFileSelection', () => {
  it('Shift takes a range, Cmd adds and removes, a plain click starts over', () => {
    const { result } = setup()
    act(() => result.current.click(plain, 'b'))
    act(() => result.current.click(shift, 'd'))
    expect([...result.current.selected].sort()).toEqual(['b', 'c', 'd'])
    expect(result.current.active).toBe('d')
    act(() => result.current.click(cmd, 'c'))
    expect([...result.current.selected].sort()).toEqual(['b', 'd'])
    act(() => result.current.click(cmd, 'a'))
    expect([...result.current.selected].sort()).toEqual(['a', 'b', 'd'])
    act(() => result.current.click(plain, 'c'))
    expect([...result.current.selected]).toEqual(['c'])
  })

  it('keeps something open when the open file is taken out, and never empties', () => {
    const { result } = setup()
    act(() => result.current.click(cmd, 'b'))
    act(() => result.current.click(cmd, 'b'))
    expect(result.current.active).toBe('a')
    act(() => result.current.click(cmd, 'a'))
    expect([...result.current.selected]).toEqual(['a'])
  })

  it('forgets files that left the list, and picks one at a time for a commit', () => {
    const { result, rerender } = setup()
    act(() => result.current.click(cmd, 'b'))
    rerender({ paths: ['b', 'c'] })
    expect([...result.current.selected]).toEqual(['b'])
    const single = setup(false).result
    act(() => single.current.click(cmd, 'b'))
    expect([...single.current.selected]).toEqual(['b'])
  })
})
