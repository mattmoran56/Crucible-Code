import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../src/renderer/hooks/useDiffHighlighting', () => ({ useDiffHighlighting: () => null }))
// jsdom has no layout, so nothing would be in view.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 20,
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 20 })),
    measureElement: () => {},
  }),
}))

import { PRDiffViewer } from '../../../../src/renderer/components/git/DiffViewer'
import { useDiffModeStore } from '../../../../src/renderer/components/git/diff/diffMode'

const PATCH = `diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,2 +1,2 @@
 keep
-old
+new
`

beforeEach(() => {
  localStorage.clear()
  useDiffModeStore.setState({ mode: null })
})

describe('<PRDiffViewer>', () => {
  it("shows the file's name and counts, not git's header lines", () => {
    const { container } = render(<PRDiffViewer patch={PATCH} filePath="src/a.ts" status="modified" />)
    expect(container).not.toHaveTextContent('diff --git')
    expect(container).not.toHaveTextContent('index 1111111')
    expect(screen.getByText('a.ts')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Modified' })).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(screen.getByText('-1')).toBeInTheDocument()
  })

  it('remembers unified or split for the next file', () => {
    const { rerender } = render(<PRDiffViewer patch={PATCH} filePath="src/a.ts" />)
    expect(screen.getByRole('radio', { name: 'Split' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Unified' }))
    rerender(<PRDiffViewer patch={PATCH.replaceAll('a.ts', 'b.ts')} filePath="src/b.ts" />)
    expect(screen.getByRole('radio', { name: 'Unified' })).toBeChecked()
    expect(localStorage.getItem('codecrucible-diff-mode')).toBe('unified')
  })

  it('folds a hunk, and unfolds for another file', () => {
    const { rerender } = render(<PRDiffViewer patch={PATCH} filePath="src/a.ts" initialMode="unified" />)
    fireEvent.click(screen.getByTitle('Collapse hunk'))
    expect(screen.queryByText('old')).toBeNull()
    rerender(<PRDiffViewer patch={PATCH.replaceAll('a.ts', 'b.ts')} filePath="src/b.ts" initialMode="unified" />)
    expect(screen.getByText('old')).toBeInTheDocument()
  })

  it('offers comments and more lines only when they would do something', () => {
    const { rerender } = render(<PRDiffViewer patch={PATCH} filePath="src/a.ts" />)
    expect(screen.queryByText('Show more lines below')).toBeNull()
    expect(screen.queryByTitle(/Add comment/)).toBeNull()
    const onExpand = vi.fn()
    rerender(<PRDiffViewer patch={PATCH} filePath="src/a.ts" onExpand={onExpand} expandEnabled onAddComment={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show more lines below' }))
    expect(onExpand).toHaveBeenCalledWith('down', expect.objectContaining({ isTail: true }))
    expect(screen.getAllByTitle(/Add comment/).length).toBeGreaterThan(0)
  })

  it('keeps a comment open with its text until it is accepted', async () => {
    const onAddComment = vi.fn().mockRejectedValueOnce(new Error('not allowed')).mockResolvedValue(undefined)
    render(<PRDiffViewer patch={PATCH} filePath="src/a.ts" onAddComment={onAddComment} />)
    fireEvent.mouseDown(screen.getAllByTitle(/Add comment/)[0])
    fireEvent.mouseUp(document)
    const box = screen.getByRole('textbox', { name: /^Comment on line/ })
    fireEvent.change(box, { target: { value: 'Why this?' } })

    const send = () => screen.getByRole('button', { name: 'Comment' })
    fireEvent.click(send())
    expect(send()).toBeDisabled()
    expect(await screen.findByRole('alert')).toHaveTextContent('not allowed')
    expect(box).toHaveValue('Why this?')

    fireEvent.click(send())
    await waitFor(() => expect(box).not.toBeInTheDocument())
    expect(onAddComment).toHaveBeenCalledTimes(2)
  })

  it('says why a file has no lines', () => {
    render(
      <PRDiffViewer
        patch={'diff --git a/x.bin b/x.bin\nindex 1..2 100644\nBinary files a/x.bin and b/x.bin differ\n'}
        filePath="x.bin"
      />
    )
    expect(screen.getByText(/Binary file/)).toBeInTheDocument()
  })
})
