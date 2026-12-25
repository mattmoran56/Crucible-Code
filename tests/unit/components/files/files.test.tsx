import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FileStatusBadge, FileTree } from '../../../../src/renderer/components/files'
import { buildFileTree } from '../../../../src/renderer/components/files/FileTree'

const file = (path: string, status = 'modified') => ({ path, status, additions: 1, deletions: 0 })

describe('<FileStatusBadge>', () => {
  it.each([
    ['added', 'A', 'Added'],
    ['renamed', 'R', 'Renamed'],
    ['removed', 'D', 'Deleted'],
    ['changed', 'M', 'Modified'],
  ])('draws %s as %s', (status, letter, label) => {
    render(<FileStatusBadge status={status} />)
    expect(screen.getByRole('img', { name: label })).toHaveTextContent(letter)
  })
})

describe('buildFileTree', () => {
  it('puts folders first and joins a folder that only holds another', () => {
    const tree = buildFileTree([file('zed.ts'), file('src/deep/only/a.ts'), file('src/deep/only/b.ts')])
    expect(tree.map((n) => n.name)).toEqual(['src/deep/only', 'zed.ts'])
    expect(tree[0].path).toBe('src/deep/only')
    expect(tree[0].children.map((n) => n.name)).toEqual(['a.ts', 'b.ts'])
  })
})

describe('<FileTree>', () => {
  const files = [file('src/a.ts'), file('src/b.ts')]

  it('moves with the arrows, folds with left and opens with Enter, from one tab stop', () => {
    const onSelect = vi.fn()
    render(<FileTree files={files} selectedFilePath="src/a.ts" onSelectFile={onSelect} />)
    const rows = () => screen.getAllByRole('treeitem')
    expect(rows().filter((r) => r.tabIndex === 0)).toEqual([rows()[1]])

    rows()[1].focus()
    fireEvent.keyDown(rows()[1], { key: 'ArrowDown' })
    expect(rows()[2]).toHaveFocus()
    fireEvent.keyDown(rows()[2], { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith('src/b.ts')

    fireEvent.keyDown(rows()[2], { key: 'ArrowLeft' })
    expect(rows()[0]).toHaveFocus()
    fireEvent.keyDown(rows()[0], { key: 'ArrowLeft' })
    expect(rows()).toHaveLength(1)
  })

  it('offers "viewed" only where it means something', () => {
    const { rerender } = render(<FileTree files={files} selectedFilePath={null} onSelectFile={() => {}} />)
    expect(screen.queryByRole('button')).toBeNull()
    const onToggleViewed = vi.fn()
    const onSelect = vi.fn()
    rerender(<FileTree files={files} selectedFilePath={null} onSelectFile={onSelect} onToggleViewed={onToggleViewed} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mark src/a.ts as viewed' }))
    expect(onToggleViewed).toHaveBeenCalledWith('src/a.ts')
    expect(onSelect).not.toHaveBeenCalled()
  })
})
