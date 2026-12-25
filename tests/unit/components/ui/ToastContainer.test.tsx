import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { ToastContainer } from '../../../../src/renderer/components/ui/ToastContainer'
import { useToastStore } from '../../../../src/renderer/stores/toastStore'

beforeEach(() => {
  vi.useFakeTimers()
  useToastStore.setState({ toasts: [] })
})

afterEach(() => {
  vi.useRealTimers()
  act(() => useToastStore.setState({ toasts: [] }))
})

describe('ToastContainer', () => {
  it('renders nothing when there are no toasts', () => {
    const { container } = render(<ToastContainer />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders one element per toast with the message', () => {
    useToastStore.getState().addToast('error', 'Something broke')
    useToastStore.getState().addToast('success', 'Saved')
    render(<ToastContainer />)
    expect(screen.getByText('Something broke')).toBeInTheDocument()
    expect(screen.getByText('Saved')).toBeInTheDocument()
  })

  it('clicking the dismiss button removes the toast', () => {
    useToastStore.getState().addToast('info', 'hello')
    render(<ToastContainer />)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('hello')).not.toBeInTheDocument()
  })

  it('marks each toast with its type, and announces errors assertively', () => {
    useToastStore.getState().addToast('error', 'bad')
    useToastStore.getState().addToast('success', 'good')
    useToastStore.getState().addToast('info', 'fyi')
    render(<ToastContainer />)
    expect(screen.getByRole('alert')).toHaveAttribute('data-type', 'error')
    expect(screen.getAllByRole('status').map((t) => t.dataset.type)).toEqual(['success', 'info'])
  })

  it('clears passing messages after a while but keeps errors until dismissed', () => {
    render(<ToastContainer />)
    act(() => {
      useToastStore.getState().addToast('error', 'Push failed')
      useToastStore.getState().addToast('success', 'Saved')
    })
    act(() => vi.advanceTimersByTime(60_000))
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    expect(screen.getByText('Push failed')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Push failed')).not.toBeInTheDocument()
  })
})
