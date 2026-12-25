import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FileExplorer } from '../../../../src/renderer/components/editor/FileExplorer'
import { changedRange } from '../../../../src/renderer/components/editor/CodeMirrorEditor'
import { useEditorStore } from '../../../../src/renderer/stores/editorStore'

const ENTRIES: Record<string, unknown[]> = {
  '/repo': [
    { name: 'src', path: '/repo/src', isDirectory: true },
    { name: 'a.ts', path: '/repo/a.ts', isDirectory: false },
  ],
  '/repo/src': [{ name: 'deep.ts', path: '/repo/src/deep.ts', isDirectory: false }],
}

let changed: (path: string) => void = () => {}
const file = {
  listDir: vi.fn(async (dir: string) => ENTRIES[dir] ?? []),
  watch: vi.fn(async () => {}),
  unwatch: vi.fn(async () => {}),
  onChanged: vi.fn((cb: (path: string) => void) => {
    changed = cb
    return () => {}
  }),
  trash: vi.fn(async () => {}),
  read: vi.fn(async () => 'from disk'),
}
const discardFile = vi.fn()

const open = (path: string) => ({ path, name: 'a.ts', content: 'x', savedContent: 'x', })

beforeEach(() => {
  vi.clearAllMocks()
  ;(window as any).api = { file, git: { discardFile, revealFile: vi.fn() } }
  useEditorStore.setState({ openFiles: [], activeFilePath: null })
})

describe('<FileExplorer>', () => {
  it('deletes a file for real, after asking, and closes its tab', async () => {
    useEditorStore.setState({ openFiles: [open('/repo/a.ts')], activeFilePath: '/repo/a.ts' })
    render(<FileExplorer repoPath="/repo" />)
    fireEvent.contextMenu(await screen.findByRole('treeitem', { name: 'a.ts' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete file' }))
    expect(file.trash).not.toHaveBeenCalled()

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete file' }))
    await waitFor(() => expect(useEditorStore.getState().openFiles).toEqual([]))
    expect(file.trash).toHaveBeenCalledExactlyOnceWith('/repo/a.ts', '/repo')
    // What it used to call, which restores a tracked file instead.
    expect(discardFile).not.toHaveBeenCalled()
  })

  it('follows changes inside opened folders and in open files', async () => {
    useEditorStore.setState({ openFiles: [open('/repo/src/deep.ts')], activeFilePath: null })
    render(<FileExplorer repoPath="/repo" />)
    fireEvent.click(await screen.findByRole('treeitem', { name: 'src' }))
    await screen.findByRole('treeitem', { name: 'deep.ts' })
    file.listDir.mockClear()
    await act(async () => changed('/repo/src/deep.ts'))
    expect(file.listDir).toHaveBeenCalledExactlyOnceWith('/repo/src')
    expect(useEditorStore.getState().openFiles[0].content).toBe('from disk')
  })
})

describe('changedRange', () => {
  it.each([
    ['one two three', 'one 2 three', { from: 4, to: 7, insert: '2' }],
    ['aaa', 'aaaa', { from: 3, to: 3, insert: 'a' }],
    ['aaaa', 'aa', { from: 2, to: 4, insert: '' }],
    ['', 'new', { from: 0, to: 0, insert: 'new' }],
  ])('turns %j into %j', (doc, text, range) => {
    expect(changedRange(doc, text)).toEqual(range)
    expect(doc.slice(0, range.from) + range.insert + doc.slice(range.to)).toBe(text)
  })
})
