import React from 'react'
import { Button } from './Button'
import { ErrorIcon } from './icons'
import { EmptyState } from './Layout'

interface Props {
  children: React.ReactNode
  filePath?: string
}

interface State {
  hasError: boolean
}

export class DiffErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('DiffErrorBoundary caught error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <EmptyState
          icon={ErrorIcon}
          title="Failed to render diff"
          description={this.props.filePath}
          action={
            <Button variant="secondary" size="sm" onClick={() => this.setState({ hasError: false })}>
              Retry
            </Button>
          }
        />
      )
    }

    return this.props.children
  }
}
