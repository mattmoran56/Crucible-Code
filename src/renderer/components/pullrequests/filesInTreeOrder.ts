import type { PRFile } from '../../../shared/types'
import { buildFileTree } from '../files/FileTree'

type Nodes = ReturnType<typeof buildFileTree>

/** The files in the order the tree lists them, so "next file" is the next one down. */
export function filesInTreeOrder(files: PRFile[]): PRFile[] {
  const walk = (nodes: Nodes): PRFile[] => nodes.flatMap((n) => (n.file ? [n.file] : walk(n.children)))
  return walk(buildFileTree(files))
}
