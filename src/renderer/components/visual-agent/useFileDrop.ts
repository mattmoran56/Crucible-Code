import { useRef, useState, type DragEvent } from 'react'
import { draggingFiles } from './attachments'

/** Handlers that take files dropped anywhere on an element; `dropping` while some hover over it. */
export function useFileDrop({ enabled, onFiles }: { enabled: boolean; onFiles: (files: File[]) => void }) {
  // Enter/leave fire for every child crossed, so count depth rather than trusting one leave.
  const depth = useRef(0)
  const [dropping, setDropping] = useState(false)
  const withFiles = (handle: (event: DragEvent) => void) => (event: DragEvent) => {
    if (draggingFiles(event.dataTransfer?.types)) handle(event)
  }
  return {
    dropping,
    handlers: {
      onDragEnter: withFiles((event) => {
        event.preventDefault()
        depth.current += 1
        setDropping(true)
      }),
      onDragOver: withFiles((event) => {
        event.preventDefault()
        event.dataTransfer.dropEffect = enabled ? 'copy' : 'none'
      }),
      onDragLeave: withFiles(() => {
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setDropping(false)
      }),
      onDrop: withFiles((event) => {
        event.preventDefault()
        depth.current = 0
        setDropping(false)
        const files = Array.from(event.dataTransfer.files ?? [])
        if (enabled && files.length > 0) onFiles(files)
      }),
    },
  }
}
