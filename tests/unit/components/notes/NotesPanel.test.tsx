import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NotesPanel } from '../../../../src/renderer/components/notes/NotesPanel'
import { useNotesStore } from '../../../../src/renderer/stores/notesStore'
import { useProjectStore } from '../../../../src/renderer/stores/projectStore'

const note = (id: string, content: string) => ({
  id,
  title: content.split('\n')[0] || 'Untitled',
  content,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: new Date(Date.now() - 3 * 3_600_000 - 1000).toISOString(),
})

const save = vi.fn(async () => {})
const del = vi.fn(async () => {})
let stored: ReturnType<typeof note>[]

beforeEach(() => {
  vi.clearAllMocks()
  stored = [note('n1', 'Checklist\n\nfirst item\nsecond item'), note('n2', '')]
  ;(window as any).api = { notes: { list: async () => stored, save, delete: del } }
  useNotesStore.setState({ notes: [], selectedNoteId: null })
  useProjectStore.setState({ projects: [], activeProjectId: 'p1' })
})

const show = async () => {
  const view = render(<NotesPanel onClose={() => {}} />)
  await screen.findByText('Checklist')
  return view
}

describe('NotesPanel', () => {
  it('shows each note with a preview of the rest and its age', async () => {
    await show()
    expect(screen.getByText('first item second item')).toBeInTheDocument()
    expect(screen.getByText('· 3h')).toBeInTheDocument()
  })

  it('asks before deleting a note with something in it', async () => {
    await show()
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete note' })[0])
    expect(del).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Delete note?' })
    await userEvent.click(Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Delete note')!)
    expect(del).toHaveBeenCalledWith('p1', 'n1')
  })

  it('deletes an empty note straight away', async () => {
    await show()
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete note' })[1])
    expect(del).toHaveBeenCalledWith('p1', 'n2')
  })

  it('saves unsaved typing on the way out, once', async () => {
    const { unmount } = await show()
    await userEvent.click(screen.getByText('Checklist'))
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'New title' } })
    unmount()
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(useNotesStore.getState().notes[0].title).toBe('New title')
  })

  it('does not write back a note deleted while it had unsaved typing', async () => {
    await show()
    await userEvent.click(screen.getByText('Checklist'))
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'New title' } })
    await userEvent.click(screen.getByRole('button', { name: 'Delete note' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete note' }).at(-1)!)
    expect(del).toHaveBeenCalledWith('p1', 'n1')
    expect(save).not.toHaveBeenCalled()
    expect(useNotesStore.getState().notes.map((n) => n.id)).toEqual(['n2'])
  })
})
