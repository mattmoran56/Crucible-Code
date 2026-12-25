import { describe, expect, it } from 'vitest'
import { parseDiffFiles } from '../../../src/renderer/lib/parseDiffFiles'

describe('parseDiffFiles', () => {
  it('lists each file with its status and counts', () => {
    const diff = [
      'diff --git a/new.ts b/new.ts',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/new.ts',
      '@@ -0,0 +1,2 @@',
      '+a',
      '+b',
      'diff --git a/gone.ts b/gone.ts',
      'deleted file mode 100644',
      '--- a/gone.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-x',
      'diff --git a/before.ts b/after.ts',
      'similarity index 90%',
      'rename from before.ts',
      'rename to after.ts',
    ].join('\n')
    expect(parseDiffFiles(diff)).toEqual([
      { path: 'new.ts', status: 'added', additions: 2, deletions: 0 },
      { path: 'gone.ts', status: 'deleted', additions: 0, deletions: 1 },
      { path: 'after.ts', status: 'renamed', additions: 0, deletions: 0 },
    ])
  })

  it('returns nothing for an empty diff', () => {
    expect(parseDiffFiles('')).toEqual([])
  })
})
