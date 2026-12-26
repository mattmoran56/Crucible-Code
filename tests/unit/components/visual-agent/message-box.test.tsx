import React, { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useAutoGrow } from '../../../../src/renderer/components/visual-agent/MessageBox'

// jsdom lays nothing out, so the field's size is made up here: 20px a line,
// 10 characters to 100px, and 0 by 0 while hidden, as in a browser.
let width = 0
let resize: () => void = () => {}

const linesOf = (el: HTMLTextAreaElement) => Math.max(1, Math.ceil(el.value.length / (width / 10)))

beforeEach(() => {
  vi.spyOn(HTMLTextAreaElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
  vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLTextAreaElement) {
    return width === 0 ? 0 : linesOf(this) * 20
  })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {}
      disconnect() {}
    }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Field({ value, max = 100 }: { value: string; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutoGrow(ref, value, max)
  return <textarea ref={ref} value={value} readOnly />
}

const height = () => screen.getByRole<HTMLTextAreaElement>('textbox').style.height
const resizeTo = (next: number) => {
  width = next
  act(() => resize())
}

describe('useAutoGrow', () => {
  it('grows with the text, up to the maximum', () => {
    width = 100
    const { rerender } = render(<Field value="short" />)
    expect(height()).toBe('20px')
    rerender(<Field value={'x'.repeat(30)} />)
    expect(height()).toBe('60px')
    rerender(<Field value={'x'.repeat(500)} />)
    expect(height()).toBe('100px')
    rerender(<Field value="" />)
    expect(height()).toBe('20px')
  })

  it('does not collapse a field that mounts hidden, and fits it once shown', () => {
    width = 0
    render(<Field value={'x'.repeat(30)} />)
    expect(height()).toBe('auto')
    resizeTo(100)
    expect(height()).toBe('60px')
  })

  it('fits text that changed while the field was hidden', () => {
    width = 100
    const { rerender } = render(<Field value="short" />)
    resizeTo(0)
    rerender(<Field value={'x'.repeat(30)} />)
    expect(height()).toBe('auto')
    resizeTo(100)
    expect(height()).toBe('60px')
  })

  it('fits again when a new width wraps the text differently', () => {
    width = 100
    render(<Field value={'x'.repeat(20)} />)
    expect(height()).toBe('40px')
    resizeTo(50)
    expect(height()).toBe('80px')
  })
})
