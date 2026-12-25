import { useEffect } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { useToastStore } from '../../stores/toastStore'
import { ToastContainer } from './ToastContainer'

const meta: Meta<typeof ToastContainer> = { title: 'UI/Toast', component: ToastContainer }
export default meta

export const Default: StoryObj = {
  render: function Default() {
    useEffect(() => {
      useToastStore.setState({
        toasts: [
          { id: '1', type: 'success', message: 'Pushed to origin' },
          { id: '2', type: 'info', message: 'The session is still being created' },
          { id: '3', type: 'warning', message: 'Two files were skipped' },
          { id: '4', type: 'error', message: 'Push failed: the remote has commits you do not have. Pull, then push again.' },
        ],
      })
      return () => useToastStore.setState({ toasts: [] })
    }, [])
    return <ToastContainer />
  },
}
