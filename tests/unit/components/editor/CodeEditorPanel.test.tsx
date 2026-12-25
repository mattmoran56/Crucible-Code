import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

vi.mock('../../../../src/renderer/components/editor/CodeMirrorEditor', () => ({ CodeMirrorEditor: () => null }))

import { CodeEditorPanel } from '../../../../src/renderer/components/editor/CodeEditorPanel'
import { useEditorStore } from '../../../../src/renderer/stores/editorStore'

it('previews markdown without running any HTML the file carries', () => {
  const content = '# Title\n\n<img src="x" onerror="window.pwned = 1">\n\n<script>window.pwned = 1</script>'
  useEditorStore.setState({
    openFiles: [{ path: '/repo/README.md', name: 'README.md', content, savedContent: content }],
    activeFilePath: '/repo/README.md',
  })
  const { container } = render(<CodeEditorPanel repoPath="/repo" />)
  fireEvent.click(screen.getByRole('button', { name: /preview/i }))
  expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument()
  expect(container.querySelector('script, [onerror]')).toBeNull()
})
