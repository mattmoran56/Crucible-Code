import React, { useEffect, useRef, useState } from 'react'
import { useNotesStore } from '../../stores/notesStore'
import { useProjectStore } from '../../stores/projectStore'
import { absoluteTime, relativeTime } from '../../lib/time'
import type { Note } from '../../../shared/types'
import { ConfirmDialog, EmptyState, IconButton, Pressable, TextArea } from '../ui'
import { ArrowLeftIcon, NotesIcon, PlusIcon, TrashIcon } from '../ui/icons'
import { RightPanel, type RightPanelProps } from '../layout/RightPanel'

export function NotesPanel({ onClose }: RightPanelProps) {
  const { activeProjectId } = useProjectStore()
  const { notes, selectedNoteId, loadNotes, addNote, deleteNote, selectNote } = useNotesStore()
  const [deleting, setDeleting] = useState<Note | null>(null)

  useEffect(() => {
    if (activeProjectId) {
      void loadNotes(activeProjectId)
    } else {
      useNotesStore.setState({ notes: [], selectedNoteId: null })
    }
  }, [activeProjectId, loadNotes])

  if (!activeProjectId) {
    return (
      <RightPanel title="Notes" onClose={onClose}>
        <EmptyState compact icon={NotesIcon} title="No project open" description="Notes belong to a project." />
      </RightPanel>
    )
  }

  const selected = notes.find((n) => n.id === selectedNoteId)
  const add = () => void addNote(activeProjectId)
  // Nothing is lost by dropping an empty note, so it goes without asking.
  const requestDelete = (note: Note) =>
    note.content.trim() ? setDeleting(note) : void deleteNote(activeProjectId, note.id)

  const deleteDialog = (
    <ConfirmDialog
      open={deleting !== null}
      onClose={() => setDeleting(null)}
      action="Delete note"
      onConfirm={() => {
        if (deleting) void deleteNote(activeProjectId, deleting.id)
      }}
    >
      <strong className="font-medium text-text">{deleting?.title}</strong> will be deleted. This can't be undone.
    </ConfirmDialog>
  )

  if (selected) {
    return (
      <RightPanel
        title={selected.title}
        leading={
          <IconButton label="Back to notes" className="-ml-1.5" onClick={() => selectNote(null)}>
            <ArrowLeftIcon />
          </IconButton>
        }
        actions={
          <IconButton label="Delete note" onClick={() => requestDelete(selected)}>
            <TrashIcon />
          </IconButton>
        }
        onClose={onClose}
      >
        <NoteEditor key={selected.id} projectId={activeProjectId} note={selected} />
        {deleteDialog}
      </RightPanel>
    )
  }

  return (
    <RightPanel
      title="Notes"
      count={notes.length}
      actions={
        <IconButton label="New note" onClick={add}>
          <PlusIcon />
        </IconButton>
      }
      onClose={onClose}
    >
      {notes.length === 0 ? (
        <EmptyState
          compact
          icon={NotesIcon}
          title="No notes yet"
          description="Keep reminders and prompts for this project here."
        />
      ) : (
        <ul aria-label="Notes" className="min-h-0 flex-1 overflow-y-auto py-1">
          {notes.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              onOpen={() => selectNote(note.id)}
              onDelete={() => requestDelete(note)}
            />
          ))}
        </ul>
      )}
      {deleteDialog}
    </RightPanel>
  )
}

/** The note's text after its title. The title comes from the first line, so that isn't repeated. */
function notePreview({ title, content }: Note): string {
  const lines = content.split('\n').map((line) => line.trim())
  return (lines[0].startsWith(title) ? lines.slice(1) : lines)
    .map((line) => line.replace(/^([-*>]|#+)\s+/, ''))
    .filter(Boolean)
    .join(' ')
}

function NoteRow({ note, onOpen, onDelete }: { note: Note; onOpen: () => void; onDelete: () => void }) {
  const preview = notePreview(note)
  return (
    <li className="group relative">
      <Pressable className="block w-full rounded-none px-3 py-1.5 hover:bg-hover" onClick={onOpen}>
        <span className="block truncate pr-7 text-sm text-text">{note.title}</span>
        <span className="flex gap-1 text-xs text-text-muted">
          {preview ? <span className="min-w-0 truncate">{preview}</span> : null}
          <span className="shrink-0" title={absoluteTime(note.updatedAt)}>
            {preview ? '· ' : ''}
            {relativeTime(note.updatedAt)}
          </span>
        </span>
      </Pressable>
      <span className="absolute right-2 top-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
        <IconButton label="Delete note" onClick={onDelete}>
          <TrashIcon />
        </IconButton>
      </span>
    </li>
  )
}

/** Saves half a second after the last keystroke, and on the way out. */
function NoteEditor({ projectId, note }: { projectId: string; note: Note }) {
  const updateNote = useNotesStore((s) => s.updateNote)
  const [content, setContent] = useState(note.content)
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; content: string } | null>(null)

  useEffect(
    () => () => {
      const unsaved = pending.current
      if (!unsaved) return
      pending.current = null
      clearTimeout(unsaved.timer)
      // A deleted note is gone; a flush must not write it back.
      if (useNotesStore.getState().notes.some((n) => n.id === note.id)) {
        void updateNote(projectId, note.id, unsaved.content)
      }
    },
    [projectId, note.id, updateNote]
  )

  const edit = (value: string) => {
    setContent(value)
    if (pending.current) clearTimeout(pending.current.timer)
    pending.current = {
      content: value,
      timer: setTimeout(() => {
        pending.current = null
        void updateNote(projectId, note.id, value)
      }, 500),
    }
  }

  return (
    <TextArea
      aria-label="Note"
      className="min-h-0 flex-1 resize-none rounded-none border-0 p-3 font-mono"
      value={content}
      onChange={(e) => edit(e.target.value)}
      placeholder="Start writing..."
      autoFocus
    />
  )
}
