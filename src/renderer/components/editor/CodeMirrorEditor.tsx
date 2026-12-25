import React, { useEffect, useRef } from 'react'
import { EditorState, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { bracketMatching, codeFolding, foldGutter, foldKeymap } from '@codemirror/language'
import { useThemeName } from '../../hooks/useThemeName'
import { useEditorStore, type OpenFile } from '../../stores/editorStore'
import { createEditorTheme } from './codemirrorTheme'
import { getLanguageExtension } from './languageMap'

const BASE_EXTENSIONS: Extension[] = [
  lineNumbers(),
  history(),
  drawSelection(),
  bracketMatching(),
  codeFolding(),
  foldGutter(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  EditorView.lineWrapping,
  keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap]),
]

const openFile = (path: string) => useEditorStore.getState().openFiles.find((f) => f.path === path)

/** The part of `text` that differs from `doc`, so replacing it leaves the cursor and scroll alone. */
export function changedRange(doc: string, text: string): { from: number; to: number; insert: string } {
  let from = 0
  const shorter = Math.min(doc.length, text.length)
  while (from < shorter && doc[from] === text[from]) from++
  let tail = 0
  while (tail < shorter - from && doc[doc.length - 1 - tail] === text[text.length - 1 - tail]) tail++
  return { from, to: doc.length - tail, insert: text.slice(from, text.length - tail) }
}

/** One editor for every open file; each gets back the cursor and scroll it was left with. */
export function CodeMirrorEditor({ file, repoPath }: { file: OpenFile; repoPath: string }) {
  const { path, content, savedContent } = file
  const theme = useThemeName()
  const container = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const shown = useRef<{ path: string; repoPath: string } | null>(null)
  const places = useRef(new Map<string, { cursor: number; scrollTop: number }>())
  // Set while text comes from disk, which isn't an edit.
  const syncing = useRef(false)

  useEffect(() => {
    const previous = shown.current
    // Leaving a file saves it.
    if (previous && previous.path !== path) void useEditorStore.getState().saveFile(previous.path, previous.repoPath)

    let cancelled = false
    void getLanguageExtension(path).then((language) => {
      if (cancelled || !container.current) return
      const doc = openFile(path)?.content ?? ''
      const place = places.current.get(path)
      const state = EditorState.create({
        doc,
        selection: { anchor: Math.min(place?.cursor ?? 0, doc.replace(/\r\n?/g, '\n').length) },
        extensions: [
          keymap.of([
            {
              key: 'Mod-s',
              run: () => {
                void useEditorStore.getState().saveFile(path, repoPath)
                return true
              },
            },
          ]),
          BASE_EXTENSIONS,
          createEditorTheme(),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !syncing.current) {
              useEditorStore.getState().updateFileContent(path, update.state.doc.toString())
            }
          }),
          language ?? [],
        ],
      })
      if (view.current) view.current.setState(state)
      else view.current = new EditorView({ state, parent: container.current })
      shown.current = { path, repoPath }
      requestAnimationFrame(() => view.current?.scrollDOM.scrollTo(0, place?.scrollTop ?? 0))
    })

    const saved = places.current
    return () => {
      cancelled = true
      if (view.current && shown.current?.path === path) {
        saved.set(path, {
          cursor: view.current.state.selection.main.head,
          scrollTop: view.current.scrollDOM.scrollTop,
        })
      }
    }
  }, [path, theme, repoPath])

  // The file changed on disk (an agent edited it) and there is nothing unsaved to lose.
  useEffect(() => {
    const editor = view.current
    if (!editor || shown.current?.path !== path || content !== savedContent) return
    const doc = editor.state.doc.toString()
    const text = content.replace(/\r\n?/g, '\n')
    if (doc === text) return
    syncing.current = true
    editor.dispatch({ changes: changedRange(doc, text) })
    syncing.current = false
  }, [path, content, savedContent])

  useEffect(
    () => () => {
      view.current?.destroy()
      view.current = null
    },
    []
  )

  return <div ref={container} className="h-full" />
}
